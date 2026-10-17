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
import { isCafeOrSnackPlace } from "./candidatePool";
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

function checkSemanticSafe(place: Place, slot: SlotType): boolean {
  const tags = place.tags.map((t) => t.toLowerCase());
  const name = place.name.toLowerCase();

  // Khách sạn không được đưa vào slot hoạt động/ăn uống trong ngày
  if (place.category === "HOTEL") return false;

  if (slot === "lunch" || slot === "dinner") {
    // Bữa ăn chính BẮT BUỘC phải là nhà hàng/quán ăn (RESTAURANT)
    if (place.category !== "RESTAURANT") return false;
    if (tags.includes("breakfast") || tags.includes("ăn sáng")) return false;
    // Bữa ăn chính PHẢI là bữa ăn no. Tuyệt đối KHÔNG chọn quán ăn vặt, đồ uống, tráng miệng
    if (isCafeOrSnackPlace(place)) return false;
  }

  if (slot === "breakfast") {
    // Bữa sáng phải là quán ăn hoặc cafe/bánh ngọt
    if (place.category !== "RESTAURANT") return false;
    const blocked = ["nhậu", "bar", "pub", "beer", "nightlife", "bbq", "nướng", "hải sản", "lẩu"];
    if (blocked.some((b) => tags.includes(b) || name.includes(b))) return false;
  }

  if (slot === "afternoon_snack") {
    // Ăn xế phải là quán cafe, ăn vặt, đồ uống
    if (place.category !== "RESTAURANT") return false;
  }

  if (slot === "morning_activity" || slot === "afternoon_activity" || slot === "evening_activity") {
    // Hoạt động tham quan: không chọn quán ăn đơn thuần làm điểm tham quan
    if (place.category === "RESTAURANT") {
      const isNightMarket = tags.includes("market") || tags.includes("chợ") || name.includes("chợ");
      if (!isNightMarket || slot !== "evening_activity") return false;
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

function candidateMatchesAnyPreference(place: Place, preferences: string[]): boolean {
  const normalized = preferences.map((p) => p.toLowerCase());
  return normalized.some((pref) => textOf(place).includes(pref));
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
  allPool: Place[]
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

  return { sanitizedNote: trimmed, hadMismatch: false };
}

// ============================================================
// Sanitize Draft (Pre-filter trước khi validate chính)
// ============================================================

function sanitizeDraftPlan(
  draft: LLMResponse,
  pool: PlacePool,
  intent: ExtractedIntent
): LLMResponse {
  const allPool = [...pool.hotels, ...pool.mainDining, ...pool.cafeAndSnacks, ...pool.attractions];
  const lookup = new Map<string, Place>();
  for (const p of allPool) lookup.set(p.id, p);

  const usedIds = new Set<string>();
  const sanitizedDays = (draft.days || []).map((day) => {
    const validAssignments: LLMSlotAssignment[] = [];
    for (const assignment of day.assignments || []) {
      const slot = assignment.slot as SlotType;
      const place = lookup.get(assignment.placeId);
      if (!place) continue;

      const slotPrefs = getSlotSpecificPrefs(intent, slot);
      // Cho phép lặp lại nếu user chỉ định rõ (VD: "đêm cả 2 ngày đi chợ đêm")
      const isExplicitRepeatAllowed =
        slot === "evening_activity" &&
        slotPrefs.some((pref) => textOf(place).includes(pref.toLowerCase()));

      if (usedIds.has(place.id) && !isExplicitRepeatAllowed) continue;
      if (!checkSemanticSafe(place, slot)) continue;
      if (reservedForEvening(place, slot, intent)) continue;

      if (slotPrefs.length > 0 && !candidateMatchesAnyPreference(place, slotPrefs)) {
        continue;
      }
      usedIds.add(place.id);
      validAssignments.push(assignment);
    }
    return { ...day, assignments: validAssignments };
  });

  return { ...draft, days: sanitizedDays };
}

// ============================================================
// Main: Validate & Repair
// ============================================================

export interface RepairResult {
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
  const sanitizedDraft = sanitizeDraftPlan(draft, pool, intent);
  draft = sanitizedDraft;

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
  let skippedSlots = 0;

  const finalDays: FinalDay[] = [];
  const unmetRequirements = new Set<string>();

  for (const template of templates) {
    const rawDay = (draft.days || []).find((d) => d.dayIndex === template.dayIndex);
    const activities: FinalActivity[] = [];
    let hadGrilledMealToday = false;

    for (const slotDef of template.slots) {
      const assignment = rawDay?.assignments?.find((a) => a.slot === slotDef.slot);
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
      if (assignment?.placeId) {
        plannerAttempted++;
        plannerTotal++;
        if (criticFlag) {
          errors.push(
            `Critic [${criticFlag.type}] loại Ngày ${template.dayIndex}/${slotDef.slot}: ${criticFlag.reason}`
          );
          criticCaught++;
          place = undefined;
        } else {
          place = lookup.get(assignment.placeId);

          if (!place) {
            errors.push(
              `Hard Validator loại Ngày ${template.dayIndex}/${slotDef.slot}: Hallucination (ID không có trong pool)`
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
            } else if (!checkSemanticSafe(place, slotDef.slot)) {
              errors.push(
                `Hard Validator loại Ngày ${template.dayIndex}/${slotDef.slot}: Sai ngữ nghĩa cứng (${place.name})`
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
              const hasSpecificRequirement = slotSpecificPrefs.length > 0;
              const requirementMatches = hasSpecificRequirement
                ? candidateMatchesAnyPreference(place, slotSpecificPrefs)
                : true;
              const isGrilled = isGrilledPlace(place);
              const isDuplicateGrilled =
                isGrilled &&
                hadGrilledMealToday &&
                !slotSpecificPrefs.some((p) => p.toLowerCase().includes("nướng"));

              if (!requirementMatches) {
                errors.push(
                  `Hard Validator loại Ngày ${template.dayIndex}/${slotDef.slot}: Không khớp yêu cầu slot (${place.name})`
                );
                plannerSemanticHard++;
                place = undefined;
              } else if (isDuplicateGrilled) {
                errors.push(
                  `Hard Validator loại Ngày ${template.dayIndex}/${slotDef.slot}: Tránh ăn nướng 2 bữa liên tiếp trong ngày (${place.name})`
                );
                plannerSemanticHard++;
                place = undefined;
              } else {
                // PASS!
                usedIds.add(place.id);
                const { sanitizedNote: sn1, hadMismatch: hm1 } = sanitizeActivityNote(assignment.note, place, allPool);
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
            checkSemanticSafe(c, slotDef.slot) &&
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
        const { sanitizedNote: finalNote, hadMismatch: hm2 } = sanitizeActivityNote(note, place, allPool);
        if (hm2) canonicalMismatchCount++;
        activities.push({
          time: slotDef.time,
          slot: slotDef.slot,
          placeId: place.id,
          note: finalNote,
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
          },
        });
      }
    }

    finalDays.push({
      dayIndex: template.dayIndex,
      theme: rawDay?.theme || `Ngày ${template.dayIndex}`,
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
      const anchor = allPool.find((p) => textOf(p).includes(anchorQuery));
      if (anchor && anchor.latitude && anchor.longitude) {
        anchorName = anchor.name;
        distanceToAnchorKm =
          Math.round(haversineKm(selectedHotel.latitude, selectedHotel.longitude, anchor.latitude, anchor.longitude) * 100) / 100;
        if (distanceToAnchorKm > 2.0) {
          accommodationStatus = "unverified";
          errors.push(`Khách sạn ${selectedHotel.name} cách ${anchor.name} ${distanceToAnchorKm}km (vượt ngưỡng 2.0km).`);
        } else {
          accommodationStatus = "satisfied";
        }
      } else {
        accommodationStatus = "unverified";
        errors.push(`Không tìm thấy tọa độ của điểm neo "${intent.spatialConstraints.hotelNear}".`);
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

  // Determine Budget Status
  const hasConflict = constraintsSummary.some((c) => c.status === "conflict");
  const budgetStatus: "confirmed" | "incomplete" =
    hasConflict || (accommodation?.required && accommodation.status !== "satisfied")
      ? "incomplete"
      : "confirmed";

  return {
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
