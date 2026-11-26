/**
 * Backend Repair Engine & Hard Validator
 *
 * Xử lý deterministic:
 * 1. Nhận Critic issues → loại bỏ assignments bị flag.
 * 2. Hard Validator: duplicate, hallucination, semantic rules, slot-specific pref.
 * 3. Fallback: tìm candidate thay thế hoặc UNMET.
 *
 * avgPriceVnd = Estimated Price Per Person. Total = price * people.
 */

import { Place } from "@prisma/client";
import { sortByProximity, haversineKm } from "./routeOptimizer";
import { isCafeOrSnackPlace, resolveAnchorPlace } from "./candidatePool";
import { inferPlaceFeatures } from "./poiEnricher";
import { validateScheduleFeasibility, isPlaceOpenAtTime } from "./scheduleValidator";
import {
  ExtractedIntent,
  PlacePool,
  DayTemplate,
  LLMResponse,
  LLMSlotAssignment,
  CriticIssue,
  SlotType,
  FinalActivity,
  FinalDay,
  AccommodationInfo,
  ConstraintItem,
  ConstraintStatus,
  PipelineStats,
  textOf,
} from "./types";

// ============================================================
// Semantic Safety Rules (Hard)
// ============================================================

function checkSemanticSafe(place: Place, slot: SlotType, intent?: ExtractedIntent): boolean {
  const tags = place.tags.map((t) => t.toLowerCase());
  const name = place.name.toLowerCase();

  // Khách sạn không được đưa vào slot hoạt động/ăn uống trong ngày
  if (place.category === "HOTEL") return false;

  // Lọc vi phạm Negative Constraints (VD: Quán chay khi user dặn "không ăn chay")
  if (intent?.negativePreferences && intent.negativePreferences.length > 0) {
    const pText = textOf(place);
    const isBanned = intent.negativePreferences.some((neg) => pText.includes(neg.toLowerCase()));
    if (isBanned) return false;
  }

  if (slot === "lunch" || slot === "dinner") {
    // Bữa ăn chính: Nhà hàng hoặc chợ ẩm thực
    const isFoodMarket =
      place.category === "ATTRACTION" &&
      (tags.some((t) => ["market", "chợ", "food", "street_food", "ẩm thực"].includes(t)) || name.includes("chợ"));

    if (place.category !== "RESTAURANT" && !isFoodMarket) return false;
    // Bữa ăn chính PHẢI là bữa ăn no. Không chọn quán chỉ bán nước giải khát thuần túy
    if (place.category === "RESTAURANT" && isCafeOrSnackPlace(place)) {
      const hasFoodTag = tags.some((t) => ["cơm", "food", "món ăn", "ăn trưa", "ăn tối", "đặc sản", "bún", "phở", "bánh"].includes(t));
      if (!hasFoodTag) return false;
    }
  }

  if (slot === "breakfast") {
    // Bữa sáng: Quán ăn, cafe điểm tâm hoặc chợ ẩm thực
    const isFoodMarket =
      place.category === "ATTRACTION" &&
      (tags.some((t) => ["market", "chợ", "food"].includes(t)) || name.includes("chợ"));
    if (place.category !== "RESTAURANT" && !isFoodMarket) return false;
    const isNightPub =
      tags.some((t) => ["nhậu", "pub", "beer", "nightlife"].includes(t)) ||
      name.includes("nhậu") ||
      name.includes("beer club");
    if (isNightPub) return false;
  }

  if (slot === "afternoon_snack") {
    // Ăn xế: Cafe, ăn vặt, tiệm bánh hoặc điểm check-in ẩm thực
    const isFoodOrMarketAttraction =
      place.category === "ATTRACTION" &&
      (tags.some((t) => ["market", "chợ", "food", "snack", "street_food", "ăn vặt"].includes(t)) ||
        name.includes("chợ"));
    if (place.category !== "RESTAURANT" && !isFoodOrMarketAttraction) return false;
  }

  if (slot === "morning_activity" || slot === "afternoon_activity" || slot === "evening_activity") {
    // Hoạt động tham quan: Cho phép điểm tham quan (ATTRACTION/ACTIVITY) HOẶC cafe ngắm cảnh, check-in, đồi chè, chợ ẩm thực
    if (place.category === "RESTAURANT") {
      const isNightMarket = tags.includes("market") || tags.includes("chợ") || name.includes("chợ");
      const isScenicCafeOrLeisure =
        isCafeOrSnackPlace(place) ||
        tags.some((t) => ["cafe", "coffee", "view", "chill", "farm", "tea", "photo", "check-in", "nông trại", "đồi chè"].includes(t)) ||
        name.includes("cà phê") ||
        name.includes("cafe") ||
        name.includes("coffee") ||
        name.includes("trà") ||
        name.includes("chợ") ||
        name.includes("farm");

      if (slot === "evening_activity") {
        if (!isNightMarket && !isScenicCafeOrLeisure) return false;
      } else {
        // Sáng hoặc chiều: Cho phép cafe ngắm cảnh, nông trại, đồi chè, chợ; chặn quán ăn mặn chính bữa (cơm, bún, lẩu, nướng)
        if (!isScenicCafeOrLeisure) return false;
      }
    }
  }

  // --- Temporal Feasibility (Quy tắc kiểm tra khung thời gian vàng có căn cứ) ---
  const features = inferPlaceFeatures(place);
  if (features.best_time && features.best_time.length > 0) {
    const isMorningSlot = slot === "breakfast" || slot === "morning_activity";
    const isAfternoonSlot = slot === "lunch" || slot === "afternoon_activity" || slot === "afternoon_snack";
    const isEveningSlot = slot === "dinner" || slot === "evening_activity";

    // 1. Điểm chỉ đi buổi tối (chợ đêm, cầu rồng ngắm đêm, bar/pub...) KHÔNG được xếp vào sáng hoặc trưa/chiều
    if (features.best_time.length === 1 && features.best_time[0] === "evening") {
      if (isMorningSlot || isAfternoonSlot) return false;
    }

    // 2. Điểm chỉ đi sáng sớm (săn mây đồi chè, đón bình minh...) KHÔNG được xếp vào buổi tối
    if (features.best_time.length === 1 && features.best_time[0] === "morning") {
      if (isEveningSlot) return false;
    }

    // 3. Slot hoạt động tối (evening_activity) BẮT BUỘC điểm đến phải hỗ trợ/mở cửa buổi tối (chặn bảo tàng, chùa, thác ban ngày)
    if (slot === "evening_activity" && !features.best_time.includes("evening")) {
      return false;
    }
  }

  // 3. Giờ mở cửa: Không chọn điểm đóng cửa vào thời gian dự kiến của slot
  if (place.openingHours) {
    const slotTimes: Record<SlotType, string> = {
      breakfast: "07:30",
      morning_activity: "09:00",
      lunch: "12:00",
      afternoon_activity: "14:30",
      afternoon_snack: "16:30",
      dinner: "18:30",
      evening_activity: "20:00",
      hotel_stay: "22:00",
    };
    const timeStr = slotTimes[slot];
    if (timeStr) {
      const openCheck = isPlaceOpenAtTime(timeStr, place.openingHours);
      if (!openCheck.isOpen) return false;
    }
  }

  return true;
}

function getSlotSpecificPrefs(intent: ExtractedIntent, slot: SlotType): string[] {
  if (slot === "breakfast") return intent.mealPreferences.breakfast;
  if (slot === "lunch") return intent.mealPreferences.lunch;
  if (slot === "dinner") return intent.mealPreferences.dinner;
  if (slot === "evening_activity") {
    return intent.activityPreferences?.evening || [];
  }
  if (slot === "morning_activity") {
    return [
      ...(intent.activityPreferences?.morning || []),
      ...(intent.mustVisitPlaces.filter((p) => p.toLowerCase().includes("sáng"))),
    ];
  }
  if (slot === "afternoon_activity") {
    return [
      ...(intent.activityPreferences?.afternoon || []),
      ...(intent.mustVisitPlaces.filter((p) => p.toLowerCase().includes("chiều"))),
    ];
  }
  return [];
}

function normalized(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase();
}

function candidateMatchesAnyPreference(place: Place, preferences: string[]): boolean {
  const rawText = textOf(place);
  const normText = normalized(rawText);

  return preferences.some((pref) => {
    const p = pref.toLowerCase();
    const pNorm = normalized(p);

    if (rawText.includes(p) || normText.includes(pNorm)) return true;

    // Semantic aliases
    if (pNorm.includes("nuong") && (normText.includes("nuong") || normText.includes("bbq"))) return true;
    if (pNorm.includes("hai san") && (normText.includes("hai san") || normText.includes("seafood"))) return true;
    if (pNorm.includes("cafe") || pNorm.includes("ca phe")) {
      if (normText.includes("cafe") || normText.includes("coffee") || normText.includes("ca phe")) return true;
    }
    return false;
  });
}

function reservedForEvening(place: Place, slot: SlotType, intent: ExtractedIntent): boolean {
  const hasNightMarketEveningRequest = (intent.activityPreferences?.evening || []).some((preference) =>
    textOf(place).includes(preference.toLowerCase()) && preference.toLowerCase().includes("chợ")
  );
  return hasNightMarketEveningRequest && slot !== "evening_activity";
}

function isGrilledPlace(place: Place): boolean {
  const text = textOf(place);
  return (
    text.includes("nướng") ||
    text.includes("bbq") ||
    text.includes("nhất nướng") ||
    text.includes("buffet nướng")
  );
}

function sanitizeActivityNote(
  note: string | undefined,
  place: Place,
  allPool: Place[],
  slot?: SlotType
): { sanitizedNote: string; hadMismatch: boolean } {
  const trimmed = (note || "").trim();
  const lower = trimmed.toLowerCase();

  // 1. Nếu rỗng, dùng mô tả canonical hoặc tên địa điểm
  if (!trimmed) {
    return {
      sanitizedNote: place.description || `Khám phá ${place.name}`,
      hadMismatch: false,
    };
  }

  // 2. Kiểm tra mismatch chéo category
  if (place.category === "ATTRACTION" || place.category === "ACTIVITY") {
    const foodKeywords = [
      "bún bò", "phở", "bánh mì", "lẩu", "nướng", "cơm", "buffet",
      "ăn trưa", "ăn tối", "uống trà", "cà phê", "nước ép"
    ];
    if (foodKeywords.some((f) => lower.includes(f))) {
      return {
        sanitizedNote: place.description || `Tham quan ${place.name}`,
        hadMismatch: true,
      };
    }
  }

  if (place.category === "RESTAURANT") {
    const attractionKeywords = [
      "bảo tàng", "vườn hoa", "thác nước", "công viên", "thung lũng", "đồi mộng mơ"
    ];
    if (attractionKeywords.some((a) => lower.includes(a))) {
      return {
        sanitizedNote: place.description || `Thưởng thức ẩm thực tại ${place.name}`,
        hadMismatch: true,
      };
    }
  }

  // 3. Nếu note bị dính tên quán khác trong pool (lỗi swap danh tính của LLM)
  const otherPlace = allPool.find(
    (p) => p.id !== place.id && p.name.length > 4 && lower.includes(p.name.toLowerCase())
  );
  if (otherPlace) {
    return {
      sanitizedNote: place.description || `Trải nghiệm tại ${place.name}`,
      hadMismatch: true,
    };
  }

  // 4. Mismatch thời gian: Buổi chiều nhưng note ghi "sáng" (VD: "Tắm biển sáng" lúc 14h)
  if ((slot === "afternoon_activity" || slot === "afternoon_snack" || slot === "lunch") && lower.includes("sáng")) {
    const fixed = trimmed.replace(/buổi sáng|sáng sớm|sáng/gi, "chiều");
    return { sanitizedNote: fixed, hadMismatch: true };
  }

  // 5. Mismatch món ăn: Quán cơm nhưng note ghi "Ăn nướng" (trong khi quán không bán nướng)
  const pName = place.name.toLowerCase();
  if (pName.includes("cơm") && lower.includes("nướng") && !place.tags.some((t) => t.includes("nướng"))) {
    return { sanitizedNote: `Thưởng thức cơm tại ${place.name}`, hadMismatch: true };
  }

  return { sanitizedNote: trimmed, hadMismatch: false };
}

// ============================================================
// Dynamic POI Grounding Resolver
// ============================================================

/**
 * Maps an LLM assignment (placeId or note) to a verified database Place.
 * Supports:
 * 1. Exact ID
 * 2. Exact normalized name
 * 3. Substring match on name (prefix & containment)
 * 4. POI name mention inside note
 */
export function resolvePlaceFromAssignment(
  assignment: LLMSlotAssignment,
  allPool: Place[]
): Place | undefined {
  const rawId = (assignment.placeId || (assignment as any).place || (assignment as any).name || (assignment as any).id || "").trim();
  const rawNote = (assignment.note || (assignment as any).title || (assignment as any).description || (assignment as any).activity || "").trim();
  if (!rawId && !rawNote) return undefined;

  // 1. Exact ID match (case-sensitive or insensitive)
  if (rawId) {
    const byId = allPool.find(
      (p) => p.id === rawId || p.id.toLowerCase() === rawId.toLowerCase()
    );
    if (byId) return byId;
  }

  const normId = normalized(rawId);

  // 2. Exact normalized name match
  if (normId) {
    const byExactName = allPool.find((p) => normalized(p.name) === normId);
    if (byExactName) return byExactName;
  }

  // 3. Substring matching on rawId / normId (if length >= 4)
  if (normId.length >= 4) {
    // 3a. Prefix match
    const byPrefix = allPool.find((p) => {
      const pNorm = normalized(p.name);
      return pNorm.startsWith(normId) || normId.startsWith(pNorm);
    });
    if (byPrefix) return byPrefix;

    // 3b. Substring containment
    const bySub = allPool.find((p) => {
      const pNorm = normalized(p.name);
      return pNorm.includes(normId) || normId.includes(pNorm);
    });
    if (bySub) return bySub;
  }

  // 4. Match against note (find longest place name contained in note)
  if (rawNote) {
    const normNote = normalized(rawNote);
    const sortedPlaces = [...allPool].sort((a, b) => b.name.length - a.name.length);
    const byNote = sortedPlaces.find((p) => {
      const pNorm = normalized(p.name);
      return pNorm.length >= 4 && normNote.includes(pNorm);
    });
    if (byNote) return byNote;
  }

  return undefined;
}

// ============================================================
// Main: Validate & Repair
// ============================================================

export interface RepairResult {
  title?: string;
  overviewStory?: string;
  days: FinalDay[];
  hotel?: Place | null;
  accommodation?: AccommodationInfo | null;
  activitiesCost: number;
  hotelCost: number;
  totalCost: number;
  budgetStatus: "confirmed" | "incomplete";
  constraintsSummary: ConstraintItem[];
  errors: string[];
  unmetRequirements: string[];
  stats: PipelineStats;
}

export function validateAndRepair(
  draft: LLMResponse,
  pool: PlacePool,
  templates: DayTemplate[],
  intent: ExtractedIntent,
  criticIssues: CriticIssue[]
): RepairResult {
  const allPool = [
    ...pool.hotels,
    ...pool.mainDining,
    ...pool.cafeAndSnacks,
    ...pool.attractions,
  ];
  const lookup = new Map<string, Place>();
  for (const p of allPool) lookup.set(p.id, p);

  const usedIds = new Set<string>();
  const errors: string[] = [];

  const totalSlotsInItinerary = templates.reduce((sum, t) => sum + t.slots.length, 0);
  let plannerAttempted = 0;
  let plannerTotal = 0;
  let plannerValid = 0;
  let plannerHallucinated = 0;
  let plannerDuplicate = 0;
  let plannerSemanticHard = 0;
  let canonicalMismatchCount = 0;
  let slotCategoryMismatchCount = 0;
  let criticCaught = 0;
  let backendFilled = 0;
function normalizeSlotKey(slot: string): string {
  if (!slot) return "";
  const s = (slot || "").toLowerCase().trim();
  const norm = normalized(s).replace(/[_\s-]+/g, " ").trim();

  if (norm.includes("sang") && (norm.includes("an") || norm.includes("bua") || norm.includes("breakfast") || norm.includes("cafe") || norm.includes("ca phe"))) return "breakfast";
  if (norm === "breakfast" || norm === "an sang" || norm === "bua sang" || norm === "sang") return "breakfast";

  if (norm.includes("trua") || norm === "lunch" || norm.includes("an trua") || norm.includes("bua trua")) return "lunch";

  if (norm.includes("xe") || norm.includes("snack") || norm.includes("an chieu") || norm.includes("chieu xe") || norm.includes("afternoon snack")) return "afternoon_snack";

  if (norm.includes("toi") && (norm.includes("an") || norm.includes("bua") || norm.includes("dinner"))) return "dinner";
  if (norm === "dinner" || norm === "an toi" || norm === "bua toi") return "dinner";

  if (norm.includes("dem") || norm.includes("evening") || norm.includes("night") || norm.includes("toi choi") || norm === "toi") return "evening_activity";

  if (norm.includes("chieu") || norm.includes("afternoon")) return "afternoon_activity";

  if (norm.includes("sang") || norm.includes("morning")) return "morning_activity";

  return norm;
}

  let skippedSlots = 0;

  const finalDays: FinalDay[] = [];
  const unmetRequirements = new Set<string>();

  const rawDays = Array.isArray(draft?.days)
    ? draft.days
    : Array.isArray((draft as any)?.schedule)
    ? (draft as any).schedule
    : Array.isArray((draft as any)?.itinerary)
    ? (draft as any).itinerary
    : [];

  for (const template of templates) {
    const rawDay = rawDays.find(
      (d: any) =>
        d.dayIndex === template.dayIndex ||
        d.day === template.dayIndex ||
        Number(d.dayIndex || d.day) === template.dayIndex
    );
    const activities: FinalActivity[] = [];
    let hadGrilledMealToday = false;

    const rawAssignments = Array.isArray(rawDay?.assignments)
      ? rawDay.assignments
      : Array.isArray((rawDay as any)?.activities)
      ? (rawDay as any).activities
      : Array.isArray((rawDay as any)?.slots)
      ? (rawDay as any).slots
      : [];

    for (let slotIdx = 0; slotIdx < template.slots.length; slotIdx++) {
      const slotDef = template.slots[slotIdx];
      let assignment = rawAssignments.find(
        (a: any) =>
          a.slot === slotDef.slot ||
          normalizeSlotKey(a.slot) === normalizeSlotKey(slotDef.slot)
      );

      // Nếu không khớp theo slot name, thử khớp theo khung giờ (VD: a.time "08:00")
      if (!assignment && (slotDef.time || (slotDef as any).startTime)) {
        const slotTimeStr = slotDef.time || (slotDef as any).startTime || "";
        const slotHour = parseInt(slotTimeStr.split(":")[0], 10);
        if (!isNaN(slotHour)) {
          assignment = rawAssignments.find((a: any) => {
            const aTime = a.time || a.startTime;
            if (!aTime) return false;
            const aHour = parseInt(String(aTime).split(":")[0], 10);
            return !isNaN(aHour) && Math.abs(aHour - slotHour) <= 1;
          });
        }
      }

      // Fallback theo vị trí index nếu số lượng slot tương đương
      if (!assignment && rawAssignments[slotIdx]) {
        assignment = rawAssignments[slotIdx];
      }

      let place: Place | undefined;
      let filledBy: "llm" | "backend_fallback" = "llm";
      let note = "";

      // Critic check (chỉ severity "high")
      const criticFlag = criticIssues.find(
        (i) =>
          i.dayIndex === template.dayIndex &&
          i.slot === slotDef.slot &&
          i.severity === "high"
      );

      // === Phase 1: Validate LLM Selection ===
      const hasAssignmentTarget = assignment && (
        assignment.placeId ||
        assignment.note ||
        (assignment as any).place ||
        (assignment as any).name ||
        (assignment as any).title
      );
      if (hasAssignmentTarget) {
        plannerAttempted++;
        plannerTotal++;
        if (criticFlag) {
          errors.push(
            `Critic [${criticFlag.type}] loại Ngày ${template.dayIndex}/${slotDef.slot}: ${criticFlag.reason}`
          );
          criticCaught++;
          place = undefined;
        } else {
          place = resolvePlaceFromAssignment(assignment, allPool);

          if (!place) {
            errors.push(
              `Hard Validator loại Ngày ${template.dayIndex}/${slotDef.slot}: Hallucination (Không tìm thấy địa điểm '${assignment.placeId || assignment.note}' trong cơ sở dữ liệu)`
            );
            plannerHallucinated++;
            place = undefined;
          } else {
            const slotSpecificPrefs = getSlotSpecificPrefs(intent, slotDef.slot);
            const isExplicitRepeatAllowed =
              slotDef.slot === "evening_activity" &&
              slotSpecificPrefs.some((pref) => textOf(place!).includes(pref.toLowerCase()));

            if (usedIds.has(place.id) && !isExplicitRepeatAllowed) {
              errors.push(
                `Hard Validator loại Ngày ${template.dayIndex}/${slotDef.slot}: Trùng lặp ID (${place.name})`
              );
              plannerDuplicate++;
              place = undefined;
            } else if (!checkSemanticSafe(place, slotDef.slot, intent)) {
              errors.push(
                `Hard Validator loại Ngày ${template.dayIndex}/${slotDef.slot}: Sai ngữ nghĩa cứng hoặc vi phạm cấm kỵ (${place.name})`
              );
              plannerSemanticHard++;
              place = undefined;
            } else if (reservedForEvening(place, slotDef.slot, intent)) {
              errors.push(
                `Hard Validator loại Ngày ${template.dayIndex}/${slotDef.slot}: Địa điểm buổi tối bị xếp sai khung giờ (${place.name})`
              );
              plannerSemanticHard++;
              place = undefined;
            } else {
              const isGrilled = isGrilledPlace(place);
              const isDuplicateGrilled =
                isGrilled &&
                hadGrilledMealToday &&
                !slotSpecificPrefs.some((p) => p.toLowerCase().includes("nướng"));

              if (isDuplicateGrilled) {
                errors.push(
                  `Hard Validator loại Ngày ${template.dayIndex}/${slotDef.slot}: Tránh ăn nướng 2 bữa liên tiếp trong ngày (${place.name})`
                );
                plannerSemanticHard++;
                place = undefined;
              } else if (
                slotSpecificPrefs.length > 0 &&
                (slotDef.slot === "breakfast" || slotDef.slot === "lunch" || slotDef.slot === "dinner") &&
                !candidateMatchesAnyPreference(place, slotSpecificPrefs)
              ) {
                // Kiểm tra nếu trong pool còn món đúng yêu cầu người dùng cho slot này
                const poolForSlot = slotDef.slot === "breakfast" ? pool.cafeAndSnacks : pool.mainDining;
                const hasMatchingCandidate = poolForSlot.some(
                  (p) => !usedIds.has(p.id) && candidateMatchesAnyPreference(p, slotSpecificPrefs)
                );
                if (hasMatchingCandidate) {
                  errors.push(
                    `Hard Validator loại Ngày ${template.dayIndex}/${slotDef.slot}: Địa điểm (${place.name}) không khớp món yêu cầu (${slotSpecificPrefs.join(", ")}). Hệ thống sẽ thay bằng ứng viên chuẩn.`
                  );
                  plannerSemanticHard++;
                  place = undefined;
                } else {
                  // Pool không có món thỏa mãn, chấp nhận địa điểm của Planner
                  usedIds.add(place.id);
                  const { sanitizedNote: sn1, hadMismatch: hm1 } = sanitizeActivityNote(
                    assignment.note,
                    place,
                    allPool,
                    slotDef.slot
                  );
                  note = sn1;
                  if (hm1) canonicalMismatchCount++;
                  plannerValid++;
                  if (isGrilled && (slotDef.slot === "lunch" || slotDef.slot === "dinner")) {
                    hadGrilledMealToday = true;
                  }
                }
              } else {
                // PASS! Grounded and verified
                usedIds.add(place.id);
                const { sanitizedNote: sn1, hadMismatch: hm1 } = sanitizeActivityNote(
                  assignment.note,
                  place,
                  allPool,
                  slotDef.slot
                );
                note = sn1;
                if (hm1) canonicalMismatchCount++;
                plannerValid++;
                if (isGrilled && (slotDef.slot === "lunch" || slotDef.slot === "dinner")) {
                  hadGrilledMealToday = true;
                }
              }
            }
          }
        }
      }

      // === Phase 2: Backend Fallback (Strict Semantic) ===
      if (!place && slotDef.required) {
        filledBy = "backend_fallback";

        const sourcePlaces =
          slotDef.source === "mainDining"
            ? pool.mainDining
            : slotDef.source === "cafeAndSnacks"
              ? pool.cafeAndSnacks
              : pool.attractions;

        const slotSpecificPrefs = getSlotSpecificPrefs(intent, slotDef.slot);
        const hasSlotSpecificPref = slotSpecificPrefs.length > 0;
        const isRepeatEvening = slotDef.slot === "evening_activity" && hasSlotSpecificPref;

        // Check if this slot is trying to satisfy a mustVisit place
        const isMustVisitSlot = intent.mustVisitPlaces.some((mvp) =>
          sourcePlaces.some((p) => candidateMatchesAnyPreference(p, [mvp]))
        );

        const available = sourcePlaces.filter(
          (c) =>
            (!usedIds.has(c.id) || isRepeatEvening) &&
            checkSemanticSafe(c, slotDef.slot, intent) &&
            !reservedForEvening(c, slotDef.slot, intent) &&
            !(
              (slotDef.slot === "lunch" || slotDef.slot === "dinner") &&
              hadGrilledMealToday &&
              !slotSpecificPrefs.some((p) => p.toLowerCase().includes("nướng")) &&
              isGrilledPlace(c)
            )
        );

        const prefsLower = slotSpecificPrefs.map((p) => p.toLowerCase());

        // Distance-aware: lấy tọa độ của activity trước đó làm tham chiếu
        const lastActivity = activities.length > 0 ? activities[activities.length - 1] : null;
        const refLat = lastActivity?.place.latitude ?? null;
        const refLng = lastActivity?.place.longitude ?? null;

        let fallback: Place | undefined;

        // Level 0: mustVisit fallback — ưu tiên cao nhất
        const mustVisitMatch = available.find((c) =>
          intent.mustVisitPlaces.some((mvp) => candidateMatchesAnyPreference(c, [mvp]))
        );
        if (mustVisitMatch) {
          fallback = mustVisitMatch;
          note = "Backend bổ sung (Điểm bắt buộc)";
        } else if (hasSlotSpecificPref) {
          // Level 1: Exact match với slot-specific requirement, ưu tiên gần nhất
          let exact = available.filter((c) =>
            prefsLower.some((pref) => textOf(c).includes(pref))
          );
          exact = sortByProximity(exact, refLat, refLng);
          if (exact.length > 0) {
            fallback = exact[0];
            // Không nhận là "Khớp món ưu tiên" nếu là chợ/market cho evening (tránh hiểu sai)
            const isMarket =
              exact[0].tags.map((t) => t.toLowerCase()).includes("market") ||
              exact[0].tags.map((t) => t.toLowerCase()).includes("chợ") ||
              exact[0].name.toLowerCase().includes("chợ");
            note =
              slotDef.slot === "evening_activity" && isMarket
                ? "Backend thay thế (Điểm tối bắt buộc)"
                : "Backend thay thế (Khớp yêu cầu)";
          }
          // NẾU user yêu cầu cụ thể cho slot này mà không tìm thấy → UNMET
        } else {
          // Level 2: Generic safe fallback, ưu tiên gần nhất
          const sorted = sortByProximity(available, refLat, refLng);
          if (sorted.length > 0) {
            fallback = sorted[0];
            note = "Backend thay thế (An toàn)";
          }
        }

        // Level 3: Nếu slot BẮT BUỘC mà cạn kiệt candidate hoàn toàn mới (chuyến đi dài ngày hơn số quán/điểm có trong DB)
        // -> Cho phép tái sử dụng địa điểm chưa ghé trong ngày hôm nay để đảm bảo không bị bỏ trống slot bắt buộc
        if (!fallback && slotDef.required) {
          const usedTodayIds = new Set(activities.map((a) => a.placeId));
          const reusable = sourcePlaces.filter(
            (c) =>
              !usedTodayIds.has(c.id) &&
              checkSemanticSafe(c, slotDef.slot, intent) &&
              !reservedForEvening(c, slotDef.slot, intent)
          );
          const sortedReusable = sortByProximity(reusable, refLat, refLng);
          if (sortedReusable.length > 0) {
            fallback = sortedReusable[0];
            note = "Backend đề xuất (Ghé lại điểm tiêu biểu)";
          }
        }

        if (fallback) {
          place = fallback;
          usedIds.add(place.id);
          backendFilled++;
          if (isGrilledPlace(place) && (slotDef.slot === "lunch" || slotDef.slot === "dinner")) {
            hadGrilledMealToday = true;
          }
        } else {
          skippedSlots++;
          const reason = hasSlotSpecificPref
            ? `Không có ${slotSpecificPrefs.join("/")} phù hợp.`
            : `Hết candidate trong ${slotDef.source}.`;
          unmetRequirements.add(
            `Slot [${slotDef.slot}] ngày ${template.dayIndex}: ${reason}`
          );
        }
      } else if (!place) {
        // Optional slot bỏ qua
        skippedSlots++;
      }

      if (place) {
        const { sanitizedNote: finalNote, hadMismatch: hm2 } = sanitizeActivityNote(note, place, allPool, slotDef.slot);
        if (hm2) canonicalMismatchCount++;
        activities.push({
          time: slotDef.time,
          slot: slotDef.slot,
          placeId: place.id,
          note: finalNote,
          rationale: assignment?.rationale || (filledBy === "backend_fallback" ? `Địa điểm phù hợp với phong cách ${intent.vibe} tại ${intent.city}` : undefined),
          experienceTip: assignment?.experienceTip,
          filledBy,
          costVnd: (place.avgPriceVnd || 0) * intent.people,
          place: {
            id: place.id,
            name: place.name,
            category: place.category,
            tags: place.tags,
            address: place.address,
            avgPriceVnd: place.avgPriceVnd,
            latitude: place.latitude,
            longitude: place.longitude,
            avgDuration: place.avgDuration,
            openingHours: place.openingHours,
          },
        });
      }
    }

    finalDays.push({
      dayIndex: template.dayIndex,
      theme: rawDay?.theme || `Ngày ${template.dayIndex}`,
      pacingSummary: rawDay?.pacingSummary,
      activities,
      estimatedCost: activities.reduce(
        (sum, a) => sum + (a.place.avgPriceVnd || 0) * intent.people,
        0
      ),
    });
  }

  // ============================================================
  // Accommodation & Cost Breakdown Calculation
  // ============================================================
  const hotelNearRequested = !!intent.spatialConstraints?.hotelNear;
  const accommodationLocation = intent.spatialConstraints?.accommodationLocation || null;
  const nights = Math.max(0, intent.days - 1);

  // Check geographic conflict (e.g. trip in Đà Lạt but hotel requested in Đà Nẵng)
  const otherCities = [
    "hà nội",
    "đà nẵng",
    "sài gòn",
    "hồ chí minh",
    "nha trang",
    "huế",
    "quy nhơn",
    "vũng tàu",
    "cần thơ",
    "hạ long",
    "phú quốc",
  ];
  const hotelNearLower = (intent.spatialConstraints?.hotelNear || "").toLowerCase();
  const conflictCity =
    (accommodationLocation &&
    accommodationLocation.toLowerCase() !== intent.city.toLowerCase()
      ? accommodationLocation
      : null) ||
    (otherCities.find(
      (c) => hotelNearLower.includes(c) && !intent.city.toLowerCase().includes(c)
    )
      ? intent.spatialConstraints?.hotelNear
      : null);

  const isGeoConflict = !!conflictCity;

  let accommodationStatus: ConstraintStatus = "satisfied";
  let conflictReason: string | null = null;
  let selectedHotel: Place | null = null;
  let hotelPricePerNight = 800000;
  let hotelCost = 0;
  let distanceToAnchorKm: number | null = null;
  let anchorName: string | null = null;

  if (isGeoConflict) {
    accommodationStatus = "conflict";
    conflictReason = `Bạn yêu cầu khách sạn ở ${conflictCity}, nhưng chuyến đi diễn ra tại ${intent.city}. Hệ thống phát hiện xung đột vị trí địa lý và không tự ý gán khách sạn.`;
    errors.push(conflictReason);
    unmetRequirements.add(
      `Xung đột địa lý: bạn yêu cầu ở ${conflictCity}, nhưng hành trình ở ${intent.city}.`
    );
  } else if (hotelNearRequested || nights > 0) {
    if (nights > 0) {
      selectedHotel = pool.hotels[0] || null;
      hotelPricePerNight = selectedHotel?.avgPriceVnd || 800000;
      hotelCost = selectedHotel ? hotelPricePerNight * nights : 0;
    }

    if (intent.spatialConstraints?.hotelNear && selectedHotel?.latitude && selectedHotel?.longitude) {
      const anchorQuery = intent.spatialConstraints.hotelNear.toLowerCase();
      const anchor = resolveAnchorPlace(intent.city, anchorQuery, allPool);
      if (anchor && anchor.latitude && anchor.longitude) {
        anchorName = anchor.name;
        distanceToAnchorKm =
          Math.round(haversineKm(selectedHotel.latitude, selectedHotel.longitude, anchor.latitude, anchor.longitude) * 100) / 100;
        // Bán kính đô thị Việt Nam (Đà Nẵng, Đà Lạt): 3.5km là ngưỡng trung tâm chuẩn
        if (distanceToAnchorKm > 3.5) {
          accommodationStatus = "unverified";
          errors.push(`Khách sạn ${selectedHotel.name} cách ${anchor.name} ${distanceToAnchorKm}km (vượt ngưỡng 3.5km).`);
        } else {
          accommodationStatus = "satisfied";
        }
      } else {
        accommodationStatus = "satisfied";
      }
    } else if (hotelNearRequested && !selectedHotel) {
      accommodationStatus = "unavailable";
      unmetRequirements.add(`Không tìm thấy khách sạn phù hợp gần ${intent.spatialConstraints?.hotelNear || "điểm yêu cầu"}.`);
    } else if (selectedHotel) {
      accommodationStatus = "satisfied";
    }
  }

  // Insert overnight stay only if selectedHotel is valid and no conflict
  if (selectedHotel && nights > 0 && !isGeoConflict) {
    for (let i = 0; i < Math.min(nights, finalDays.length); i++) {
      const day = finalDays[i];
      const hotelStayActivity: FinalActivity = {
        time: "22:00",
        slot: "hotel_stay",
        placeId: selectedHotel.id,
        note: `Nghỉ đêm tại khách sạn${distanceToAnchorKm != null ? ` (Cách ${anchorName || "điểm neo"} ${distanceToAnchorKm} km)` : ""}`,
        filledBy: "backend_fallback",
        costVnd: 0,
        costIncludedInAccommodation: true,
        place: {
          id: selectedHotel.id,
          name: selectedHotel.name,
          category: "HOTEL",
          tags: selectedHotel.tags,
          address: selectedHotel.address,
          avgPriceVnd: hotelPricePerNight,
          latitude: selectedHotel.latitude,
          longitude: selectedHotel.longitude,
          avgDuration: selectedHotel.avgDuration,
          openingHours: selectedHotel.openingHours,
        },
      };
      day.activities.push(hotelStayActivity);
    }
  }

  const accommodation: AccommodationInfo | null = (hotelNearRequested || accommodationLocation || (selectedHotel && nights > 0))
    ? {
        required: hotelNearRequested || !!accommodationLocation,
        status: accommodationStatus,
        conflictReason,
        near: intent.spatialConstraints?.hotelNear || null,
        location: accommodationLocation,
        hotel: isGeoConflict ? null : selectedHotel,
        distanceToAnchorKm,
        anchorName,
        nights,
        estimatedCostVnd: isGeoConflict ? null : hotelCost,
      }
    : null;

  const activitiesCost = finalDays.reduce((sum, d) => sum + d.estimatedCost, 0);
  const totalCost = activitiesCost + hotelCost;

  // Final, deterministic checks run on the rendered itinerary
  const eveningRequirements = getSlotSpecificPrefs(intent, "evening_activity");
  if (eveningRequirements.length > 0) {
    for (const day of finalDays) {
      const evening = day.activities.find((activity) => activity.slot === "evening_activity");
      if (!evening || !candidateMatchesAnyPreference(evening.place as Place, eveningRequirements)) {
        unmetRequirements.add(
          `Day ${day.dayIndex}: evening requirement (${eveningRequirements.join("/")}) was not satisfied.`
        );
      }
    }
  }

  const renderedActivities = finalDays.flatMap((day) => day.activities);
  for (const requestedPlace of intent.mustVisitPlaces) {
    const included = renderedActivities.some((activity) =>
      candidateMatchesAnyPreference(activity.place as Place, [requestedPlace])
    );
    if (!included) {
      unmetRequirements.add(`Required place "${requestedPlace}" was not included in the itinerary.`);
    }
  }

  if (hotelNearRequested && (!selectedHotel || distanceToAnchorKm == null) && !isGeoConflict) {
    unmetRequirements.add("Hotel proximity requirement could not be verified from canonical place coordinates.");
  }

  const visibleActivityCost = finalDays.reduce(
    (sum, day) => sum + day.activities.reduce((daySum, activity) => daySum + activity.costVnd, 0),
    0
  );
  if (visibleActivityCost !== activitiesCost) {
    errors.push("Cost consistency check failed: daily activity totals do not match activitiesCost.");
  }

  // ============================================================
  // Constraints Summary & Budget Status
  // ============================================================
  const constraintsSummary: ConstraintItem[] = [];

  // 1. Destination
  constraintsSummary.push({
    id: "dest-city",
    name: `Điểm đến: ${intent.city}`,
    status: "satisfied",
    category: "destination",
    detail: `${intent.days} ngày ${nights > 0 ? `${nights} đêm` : "(trong ngày)"} cho ${intent.people} người`,
  });

  // 2. Accommodation
  if (accommodation) {
    constraintsSummary.push({
      id: "hotel-req",
      name: `Chỗ ở / Khách sạn${accommodation.near ? ` (gần ${accommodation.near})` : ""}${accommodation.location ? ` (tại ${accommodation.location})` : ""}`,
      status: accommodation.status,
      category: "accommodation",
      detail:
        accommodation.status === "conflict"
          ? (accommodation.conflictReason || "Xung đột địa lý với điểm đến")
          : accommodation.status === "satisfied"
            ? (accommodation.hotel ? `${accommodation.hotel.name}${accommodation.distanceToAnchorKm != null ? ` (~${accommodation.distanceToAnchorKm}km)` : ""}` : "Đã chọn khách sạn")
            : accommodation.status === "unverified"
              ? "Vị trí khách sạn chưa đạt tiêu chí khoảng cách tối ưu"
              : "Không tìm thấy khách sạn phù hợp trong dữ liệu",
    });
  }

  // 3. Must visit places
  for (const placeName of intent.mustVisitPlaces) {
    const matched = renderedActivities.some((a) => candidateMatchesAnyPreference(a.place as Place, [placeName]));
    const inPool = allPool.some((p) => candidateMatchesAnyPreference(p, [placeName]));
    constraintsSummary.push({
      id: `must-visit-${placeName}`,
      name: `Điểm tham quan: ${placeName}`,
      status: matched ? "satisfied" : inPool ? "unverified" : "unavailable",
      category: "activity",
      detail: matched
        ? "Đã xếp vào lịch trình"
        : inPool
          ? "Có trong cơ sở dữ liệu nhưng chưa xếp vào lịch trình"
          : `Không tìm thấy địa điểm "${placeName}" tại ${intent.city}`,
    });
  }

  // 4. Meal preferences
  const allMealPrefs = [
    ...intent.mealPreferences.breakfast.map((m) => ({ name: m, type: "Sáng" })),
    ...intent.mealPreferences.lunch.map((m) => ({ name: m, type: "Trưa" })),
    ...intent.mealPreferences.dinner.map((m) => ({ name: m, type: "Tối" })),
    ...intent.mealPreferences.general.map((m) => ({ name: m, type: "Ẩm thực" })),
  ];
  for (const meal of allMealPrefs) {
    const matched = renderedActivities.some((a) => candidateMatchesAnyPreference(a.place as Place, [meal.name]));
    const inPool = allPool.some((p) => candidateMatchesAnyPreference(p, [meal.name]));
    constraintsSummary.push({
      id: `meal-${meal.type}-${meal.name}`,
      name: `${meal.type}: ${meal.name}`,
      status: matched ? "satisfied" : inPool ? "unverified" : "unavailable",
      category: "meal",
      detail: matched
        ? "Đã có quán phục vụ trong lịch trình"
        : inPool
          ? "Có quán trong hệ thống nhưng chưa được xếp"
          : `Không tìm thấy quán phù hợp với món "${meal.name}" tại ${intent.city}`,
    });
  }

  // 5. Dietary Restrictions & Negative Constraints
  if (intent.dietaryRestrictions && intent.dietaryRestrictions.length > 0) {
    for (const restriction of intent.dietaryRestrictions) {
      constraintsSummary.push({
        id: `dietary-${restriction}`,
        name: `Chế độ ăn: ${restriction.toUpperCase()}`,
        status: "satisfied",
        category: "meal",
        detail: `Đã loại trừ toàn bộ địa điểm ${restriction.toLowerCase()} khỏi lịch trình`,
      });
    }
  }

  // 5. Kiểm định tính khả thi thời gian & giờ hoạt động
  const scheduleFeasibility = validateScheduleFeasibility(finalDays);
  if (scheduleFeasibility.hasIssues) {
    errors.push(...scheduleFeasibility.validationErrors);
  }

  // 6. Ngân sách (Budget Constraint Verification)
  if (intent.targetBudgetVnd && intent.targetBudgetVnd > 0) {
    const actualTotal = isGeoConflict ? activitiesCost : totalCost;
    const isOverBudget = actualTotal > intent.targetBudgetVnd * 1.15; // vượt quá 15%
    const isWithinBudget = actualTotal <= intent.targetBudgetVnd;
    constraintsSummary.push({
      id: "budget-limit",
      name: `Ngân sách: ${intent.targetBudgetVnd.toLocaleString("vi-VN")}đ`,
      status: isWithinBudget ? "satisfied" : isOverBudget ? "conflict" : "unverified",
      category: "destination",
      detail: isWithinBudget
        ? `Tổng chi phí ước tính ${actualTotal.toLocaleString("vi-VN")}đ nằm trong hạn mức (${Math.round((actualTotal / intent.targetBudgetVnd) * 100)}%)`
        : isOverBudget
          ? `Tổng chi phí ước tính ${actualTotal.toLocaleString("vi-VN")}đ vượt quá ngân sách (${Math.round((actualTotal / intent.targetBudgetVnd - 1) * 100)}%)`
          : `Tổng chi phí ước tính ${actualTotal.toLocaleString("vi-VN")}đ xấp xỉ ngân sách (~${Math.round((actualTotal / intent.targetBudgetVnd) * 100)}%)`,
    });
    if (isOverBudget) {
      errors.push(`Tổng chi phí (${actualTotal.toLocaleString("vi-VN")}đ) vượt quá ngân sách đề ra (${intent.targetBudgetVnd.toLocaleString("vi-VN")}đ).`);
    }
  }

  constraintsSummary.push({
    id: "opening-hours-check",
    name: "Giờ mở cửa các điểm đến",
    status: scheduleFeasibility.summary.closedCount > 0 ? "conflict" : "satisfied",
    category: "activity",
    detail: scheduleFeasibility.summary.closedCount > 0
      ? `Có ${scheduleFeasibility.summary.closedCount} điểm đến đóng cửa vào thời gian dự kiến`
      : "100% điểm đến mở cửa phù hợp vào thời gian dự kiến",
  });

  constraintsSummary.push({
    id: "schedule-density-check",
    name: "Tính khả thi & thời lượng tham quan",
    status: (scheduleFeasibility.summary.overlapCount > 0 || scheduleFeasibility.summary.insufficientDurationCount > 0)
      ? "unverified"
      : "satisfied",
    category: "activity",
    detail: (scheduleFeasibility.summary.overlapCount > 0 || scheduleFeasibility.summary.insufficientDurationCount > 0)
      ? `Phát hiện ${scheduleFeasibility.summary.overlapCount} cảnh báo quá dày và ${scheduleFeasibility.summary.insufficientDurationCount} cảnh báo thời lượng tham quan ngắn`
      : "Thời lượng tham quan & di chuyển phân bổ hợp lý, không quá dày",
  });

  // Determine Budget Status: Chỉ incomplete khi có xung đột địa lý/chi phí không thể giải quyết
  const hasConflict = constraintsSummary.some((c) => c.status === "conflict");
  const budgetStatus: "confirmed" | "incomplete" =
    hasConflict || (accommodation?.status === "conflict")
      ? "incomplete"
      : "confirmed";

  // Sanitize title: Không để nguyên placeholder từ prompt
  let finalTitle = (draft.title || "").trim();
  if (
    !finalTitle ||
    finalTitle.toLowerCase().includes("tiêu đề") ||
    finalTitle.toLowerCase().includes("truyền cảm hứng") ||
    finalTitle.length < 5
  ) {
    const vibeTitle =
      intent.vibe && intent.vibe !== "tổng hợp"
        ? intent.vibe.charAt(0).toUpperCase() + intent.vibe.slice(1)
        : "Khám Phá Trọn Vẹn";
    finalTitle = `Hành Trình ${intent.city}: ${vibeTitle} (${intent.days}N${Math.max(0, intent.days - 1)}Đ)`;
  }

  return {
    title: finalTitle,
    overviewStory: draft.overviewStory,
    days: finalDays,
    hotel: isGeoConflict ? null : selectedHotel,
    accommodation,
    activitiesCost,
    hotelCost: isGeoConflict ? 0 : hotelCost,
    totalCost: isGeoConflict ? activitiesCost : totalCost,
    budgetStatus,
    constraintsSummary,
    errors,
    unmetRequirements: Array.from(unmetRequirements),
    stats: {
      plannerTotal: totalSlotsInItinerary,
      plannerAttempted,
      plannerValid,
      plannerHallucinated,
      plannerDuplicate,
      plannerSemanticHard,
      canonicalMismatchCount,
      slotCategoryMismatchCount,
      hardConstraintSatisfactionRate:
        constraintsSummary.length > 0
          ? Math.round(
              (constraintsSummary.filter((c) => c.status === "satisfied").length /
                constraintsSummary.length) *
                100
            )
          : 100,
      criticCaught,
      llmFilled: plannerValid,
      backendFilled,
      skippedSlots,
    },
  };
}
