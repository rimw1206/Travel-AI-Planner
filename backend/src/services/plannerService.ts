/**
 * Planner Service v9 — Final Architecture Refinement.
 *
 * Sửa toàn diện từ v8.1:
 *  1. Intent: Tách rõ general preference vs slot-specific requirement.
 *  2. Planner: Cực kỳ explicit closed-world. Anti-duplicate mạnh.
 *  3. Critic: Không biến general preference thành hard slot requirement.
 *  4. Backend Fallback: Chỉ apply slot-specific prefs cho đúng slot đó.
 *  5. Giảm hallucination bằng prompt engineering + format rõ ràng hơn.
 *  6. schedule_issue chỉ dựa trên metadata, không dựa pretrained knowledge.
 */

import { prisma } from "../db/prismaClient";
import { Place } from "@prisma/client";
import { callLLMForJSON, callLLM } from "./llmService";

// ============================================================
// Types
// ============================================================

export interface TripRequest {
  message: string;
  city?: string;
  days?: number;
  people?: number;
  budget?: string;
  interests?: string[];
}

export interface StructuredMeals {
  breakfast: string[];   // slot-specific: user muốn ăn X buổi sáng
  lunch: string[];       // slot-specific
  dinner: string[];      // slot-specific
  general: string[];     // chung, không chỉ định bữa (VD: "ăn vặt", "cafe")
}

export interface ExtractedIntent {
  city: string;
  days: number;
  people: number;
  budget: "low" | "medium" | "high";
  interests: string[];          // focus chung: cafe, chụp hình, chill...
  mealPreferences: StructuredMeals;
  vibe: string;
}

interface PlacePool {
  hotels: Place[];
  mainDining: Place[];
  cafeAndSnacks: Place[];
  attractions: Place[];
}

type SlotType =
  | "breakfast"
  | "morning_activity"
  | "lunch"
  | "afternoon_activity"
  | "afternoon_snack"
  | "dinner"
  | "evening_activity";

interface SlotDef {
  slot: SlotType;
  time: string;
  source: "cafeAndSnacks" | "mainDining" | "attractions";
  required: boolean;
}

interface DayTemplate {
  dayIndex: number;
  slots: SlotDef[];
}

interface LLMSlotAssignment {
  slot: string;
  placeId: string;
  note: string;
}

interface LLMResponse {
  title: string;
  days: Array<{
    dayIndex: number;
    theme: string;
    assignments: LLMSlotAssignment[];
  }>;
  usedPlaceIds?: string[];
}

interface FinalActivity {
  time: string;
  slot: SlotType;
  placeId: string;
  note: string;
  filledBy: "llm" | "backend_fallback";
  place: {
    id: string;
    name: string;
    category: string;
    tags: string[];
    address: string | null;
    avgPriceVnd: number | null;
    latitude: number | null;
    longitude: number | null;
  };
}

interface FinalDay {
  dayIndex: number;
  theme: string;
  activities: FinalActivity[];
  estimatedCost: number;
}

export interface CriticIssue {
  dayIndex: number;
  slot: string;
  placeId: string;
  type:
    | "slot_mismatch"
    | "meal_preference_mismatch"
    | "requirement_mismatch"
    | "requirement_drift"
    | "schedule_issue"
    | "description_mismatch";
  severity: "high" | "medium" | "low";
  reason: string;
}

export interface CriticResponse {
  valid: boolean;
  issues: CriticIssue[];
}

export interface PlannerResult {
  intent: ExtractedIntent;
  pool: {
    hotels: number;
    mainDining: number;
    cafeAndSnacks: number;
    attractions: number;
  };
  itinerary: {
    title: string;
    days: FinalDay[];
    totalCost: number;
    unmetRequirements: string[];
    validationErrors: string[];
    stats: {
      plannerTotal: number;
      plannerValid: number;
      plannerHallucinated: number;
      plannerDuplicate: number;
      plannerSemanticHard: number;
      criticCaught: number;
      llmFilled: number;
      backendFilled: number;
      skippedSlots: number;
      hallucinations: number;
      hardCaught: number;
      plannerSelectionRate: number;
    };
  };
  criticIssues: CriticIssue[];
}

// ============================================================
// Bước 1: Agent 1 — Intent Extraction
// ============================================================

async function extractIntent(message: string): Promise<ExtractedIntent> {
  const prompt = `Trích xuất JSON intent du lịch. CHỈ lấy thông tin CÓ THẬT TRONG CÂU.

QUY TẮC NGHIÊM NGẶT:
- TUYỆT ĐỐI KHÔNG ĐƯỢC thêm sở thích, món ăn, hoạt động mà user KHÔNG HỀ NHẮC TỚI.
  VD: User nói "ăn lẩu nướng tối" → dinner: ["lẩu", "nướng"]. KHÔNG tự thêm "hải sản", "BBQ", "steak".
- mealPreferences: Phân biệt rõ.
  + User nói "ăn lẩu nướng TỐI" → dinner: ["lẩu", "nướng"]. Bữa khác để [].
  + User nói "thích ăn vặt" (không nói bữa nào) → general: ["ăn vặt"]. KHÔNG đặt vào breakfast/lunch/dinner.
  + Nếu user không nhắc gì về món ăn → tất cả mảng để rỗng [].
- interests: Chỉ hoạt động/sở thích thực sự có trong câu. Không trùng với vibe.
  + "cafe", "ăn vặt", "chụp hình", "tham quan" là interests.
- vibe: Phong cách chuyến đi. CHỈ trích xuất nếu user NÓI RÕ hoặc NGỤ Ý RẤT RÕ RÀNG.
  + User nói "chill" hoặc "thư giãn" → vibe: "chill".
  + User nói "khám phá" hoặc "tham quan nhiều nơi" → vibe: "khám phá".
  + User nói "phượt" → vibe: "phượt".
  + Nếu KHÔNG RÕ → vibe: "tổng hợp".
  KHÔNG ĐƯỢC tự bịa vibe. "chill" không phải mặc định.

Câu: "${message}"

{
  "city": "tên thành phố (mặc định Đà Lạt)",
  "days": 1,
  "people": 2,
  "budget": "low|medium|high",
  "interests": [],
  "mealPreferences": { "breakfast": [], "lunch": [], "dinner": [], "general": [] },
  "vibe": "tổng hợp"
}`;

  let raw: any = {};
  try {
    raw = await callLLMForJSON(prompt);
  } catch (e) {
    /* fallback below */
  }

  const parseArr = (val: any): string[] =>
    Array.isArray(val)
      ? val
          .filter((v: any) => typeof v === "string")
          .map((v: string) => v.trim())
          .filter((v: string) => v.length > 0)
      : [];

  const rawMeals =
    typeof raw.mealPreferences === "object" && raw.mealPreferences
      ? raw.mealPreferences
      : {};

  // Normalize vibe — default to "tổng hợp" (neutral) if LLM doesn't extract one
  const vibe = (typeof raw.vibe === "string" && raw.vibe ? raw.vibe : "tổng hợp")
    .trim()
    .toLowerCase();

  // Normalize interests: remove vibe duplicates
  let interests = parseArr(raw.interests);
  interests = interests.filter((i) => i.toLowerCase() !== vibe);

  return {
    city: typeof raw.city === "string" && raw.city ? raw.city.trim() : "Đà Lạt",
    days: typeof raw.days === "number" && raw.days > 0 ? Math.min(raw.days, 7) : 1,
    people: typeof raw.people === "number" && raw.people > 0 ? raw.people : 2,
    budget: ["low", "medium", "high"].includes(raw.budget) ? raw.budget : "medium",
    interests,
    mealPreferences: {
      breakfast: parseArr(rawMeals.breakfast),
      lunch: parseArr(rawMeals.lunch),
      dinner: parseArr(rawMeals.dinner),
      general: parseArr(rawMeals.general || rawMeals.any),
    },
    vibe,
  };
}

// ============================================================
// Bước 2: Candidate Pool & Templates
// ============================================================

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

const CAFE_SNACK_TAGS = new Set([
  "coffee", "cafe", "dessert", "snack", "pastry", "sweet", "drinks",
]);

function textOf(p: Place): string {
  return (p.name + " " + p.tags.join(" ") + " " + (p.description || "")).toLowerCase();
}

async function buildPlacePool(intent: ExtractedIntent): Promise<PlacePool> {
  const allPlaces = await prisma.place.findMany({ where: { city: intent.city } });

  const hotels = shuffle(allPlaces.filter((p) => p.category === "HOTEL"));
  const attractions = shuffle(
    allPlaces.filter((p) => p.category === "ATTRACTION" || p.category === "ACTIVITY")
  );
  const restaurants = allPlaces.filter((p) => p.category === "RESTAURANT");
  const cafeAndSnacks = shuffle(
    restaurants.filter((p) => p.tags.some((t) => CAFE_SNACK_TAGS.has(t)))
  );

  let mainDining = restaurants.filter(
    (p) => !p.tags.some((t) => CAFE_SNACK_TAGS.has(t))
  );

  // Đẩy exact match lên đầu (cho tất cả slot-specific + general prefs)
  const allPrefs = [
    ...intent.mealPreferences.breakfast,
    ...intent.mealPreferences.lunch,
    ...intent.mealPreferences.dinner,
    ...intent.mealPreferences.general,
  ].map((p) => p.toLowerCase());

  if (allPrefs.length > 0) {
    const matched = mainDining.filter((p) =>
      allPrefs.some((pref) => textOf(p).includes(pref))
    );
    const unmatched = mainDining.filter((p) => !matched.includes(p));
    mainDining = [...shuffle(matched), ...shuffle(unmatched)];
  } else {
    mainDining = shuffle(mainDining);
  }

  const d = Math.max(1, intent.days);
  return {
    hotels: hotels.slice(0, Math.min(2, hotels.length)),
    mainDining: mainDining.slice(0, Math.min(8 * d, mainDining.length)),
    cafeAndSnacks: cafeAndSnacks.slice(0, Math.min(6 * d, cafeAndSnacks.length)),
    attractions: attractions.slice(0, Math.min(8 * d, attractions.length)),
  };
}

function buildDayTemplates(days: number): DayTemplate[] {
  return Array.from({ length: days }, (_, i) => ({
    dayIndex: i + 1,
    slots: [
      { slot: "breakfast" as SlotType, time: "07:30 - 08:30", source: "cafeAndSnacks" as const, required: true },
      { slot: "morning_activity" as SlotType, time: "09:00 - 11:00", source: "attractions" as const, required: true },
      { slot: "lunch" as SlotType, time: "11:30 - 13:00", source: "mainDining" as const, required: true },
      { slot: "afternoon_activity" as SlotType, time: "14:00 - 16:00", source: "attractions" as const, required: true },
      { slot: "afternoon_snack" as SlotType, time: "16:00 - 17:00", source: "cafeAndSnacks" as const, required: false },
      { slot: "dinner" as SlotType, time: "18:00 - 19:30", source: "mainDining" as const, required: true },
      { slot: "evening_activity" as SlotType, time: "20:00 - 21:30", source: "attractions" as const, required: false },
    ],
  }));
}

// ============================================================
// Bước 3: Agent 2 — Planner (Closed-World, Anti-Duplicate)
// ============================================================

function buildCandidateBlock(label: string, places: Place[], allPrefs: string[]): string {
  if (places.length === 0) return "";
  const lines = places.map((p) => {
    const match = allPrefs.some((pref) => textOf(p).includes(pref));
    const star = match ? " ⭐" : "";
    return `    ${p.id}  "${p.name}"  [${p.tags.join(",")}]${star}`;
  });
  return `  ${label} (${places.length} candidates):\n${lines.join("\n")}`;
}

function getSlotSpecificPrefs(intent: ExtractedIntent, slot: SlotType): string[] {
  if (slot === "breakfast") return intent.mealPreferences.breakfast;
  if (slot === "lunch") return intent.mealPreferences.lunch;
  if (slot === "dinner") return intent.mealPreferences.dinner;
  return [];
}

function candidateMatchesAnyPreference(place: Place, preferences: string[]): boolean {
  const normalized = preferences.map((p) => p.toLowerCase());
  return normalized.some((pref) => textOf(place).toLowerCase().includes(pref));
}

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
      if (usedIds.has(place.id)) continue;
      if (!checkSemanticSafe(place, slot)) continue;
      const slotPrefs = getSlotSpecificPrefs(intent, slot);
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

async function runPlanner(
  intent: ExtractedIntent,
  pool: PlacePool,
  templates: DayTemplate[]
): Promise<LLMResponse> {
  const allPrefs = [
    ...intent.mealPreferences.breakfast,
    ...intent.mealPreferences.lunch,
    ...intent.mealPreferences.dinner,
    ...intent.mealPreferences.general,
  ].map((p) => p.toLowerCase());

  const poolBlock = [
    buildCandidateBlock("MAIN_DINING (cho lunch, dinner)", pool.mainDining, allPrefs),
    buildCandidateBlock("CAFE_SNACK (cho breakfast, afternoon_snack)", pool.cafeAndSnacks, allPrefs),
    buildCandidateBlock("ATTRACTIONS (cho morning/afternoon/evening activity)", pool.attractions, allPrefs),
  ]
    .filter(Boolean)
    .join("\n\n");

  // Collect all valid IDs for emphasis
  const allIds = [...pool.mainDining, ...pool.cafeAndSnacks, ...pool.attractions].map(
    (p) => p.id
  );

  const slotDesc = templates
    .map(
      (t) =>
        `Ngày ${t.dayIndex}:\n` +
        t.slots
          .map((s) => `    ${s.slot} (${s.time}) ← ${s.source.toUpperCase()}`)
          .join("\n")
    )
    .join("\n");

  const mealNotes: string[] = [];
  if (intent.mealPreferences.dinner.length > 0)
    mealNotes.push(`  Dinner PHẢI là: ${intent.mealPreferences.dinner.join(", ")}`);
  if (intent.mealPreferences.lunch.length > 0)
    mealNotes.push(`  Lunch PHẢI là: ${intent.mealPreferences.lunch.join(", ")}`);
  if (intent.mealPreferences.breakfast.length > 0)
    mealNotes.push(`  Breakfast PHẢI là: ${intent.mealPreferences.breakfast.join(", ")}`);
  if (intent.mealPreferences.general.length > 0)
    mealNotes.push(`  Ưu tiên chung (không bắt buộc cho slot cụ thể): ${intent.mealPreferences.general.join(", ")}`);

  const prompt = `BẠN LÀ HỆ THỐNG ĐIỀN LỊCH TRÌNH. BẠN KHÔNG CÓ KIẾN THỨC NÀO NGOÀI CANDIDATE POOL.

═══ CHUYẾN ĐI ═══
Thành phố: ${intent.city}
Số ngày: ${intent.days}
Vibe: ${intent.vibe}
Focus: ${intent.interests.join(", ") || "không cụ thể"}
${mealNotes.length > 0 ? "Yêu cầu món ăn:\n" + mealNotes.join("\n") : ""}

═══ CANDIDATE POOL (ĐÂY LÀ NGUỒN DỮ LIỆU DUY NHẤT) ═══
${poolBlock}

═══ KHUNG LỊCH TRÌNH ═══
${slotDesc}

═══ QUY TẮC TUYỆT ĐỐI ═══
1. CLOSED WORLD: Chỉ được dùng placeId có trong CANDIDATE POOL ở trên.
   - KHÔNG ĐƯỢC tạo placeId mới.
   - KHÔNG ĐƯỢC suy ra ID từ tên địa điểm.
   - KHÔNG ĐƯỢC dùng kiến thức bên ngoài.

2. MỖI NGÀY CHỈ TỰ QUẢN LÝ CHO SLOT CỦA NGÀY ĐÓ: Hãy chọn theo order: breakfast → morning_activity → lunch → afternoon_activity → afternoon_snack → dinner → evening_activity.
   - Thêm nhiều state hơn không phải lúc nào cũng tốt cho model 7B.
   - Vì vậy, chỉ cần đảm bảo mỗi placeId chưa được dùng trong cùng chuyến đi.

3. DUPLICATE PREVENTION: Mỗi placeId chỉ xuất hiện 1 lần trong toàn bộ itinerary.
   - Nếu placeId đã có trong một slot nào trước đó thì không chọn lại.
   - Nếu không có candidate phù hợp còn lại, bỏ trống slot đó.

4. ĐÚNG SOURCE: breakfast/snack ← CAFE_SNACK. lunch/dinner ← MAIN_DINING. activity ← ATTRACTIONS.

5. BỎ TRỐNG NẾU THIẾU: Nếu không có candidate phù hợp → bỏ qua slot. KHÔNG bịa.

6. MEAL PREFERENCES LÀ SLOT-SPECIFIC:
   - Dinner yêu cầu "lẩu/nướng" chỉ áp dụng cho dinner.
   - Lunch không phải inherit dinner requirement.
   - Candidate phù hợp với lunch/dinner chỉ nếu nó nằm đúng source và tương ứng với mục tiêu bữa ăn đó.
   - Nếu slot không có requirement cụ thể thì mới xét general interests.

7. TỐI THIỂU: Chọn ít nhất mỗi slot nếu có candidate phù hợp; không dùng "không chọn gì" như cách an toàn khi một slot vẫn có thể điền được.

8. Mô tả note phải đúng địa điểm được chọn, tối đa 10 từ.

═══ OUTPUT FORMAT (JSON, KHÔNG markdown) ═══
{
  "title": "Tên chuyến đi ngắn gọn",
  "days": [
    {
      "dayIndex": 1,
      "theme": "Chủ đề 3 từ",
      "assignments": [
        {"slot": "breakfast", "placeId": "PLACE_ID_FROM_POOL", "note": "10 từ"}
      ]
    }
  ],
  "usedPlaceIds": []
}`;

  try {
    return await callLLMForJSON<LLMResponse>(prompt);
  } catch {
    return { title: `Chuyến đi ${intent.city}`, days: [] };
  }
}

// ============================================================
// Bước 4: Agent 3 — Critic (Thuần Semantic)
// ============================================================

async function runCritic(
  userMessage: string,
  intent: ExtractedIntent,
  pool: PlacePool,
  draft: LLMResponse
): Promise<CriticResponse> {
  const allPool = [
    ...pool.hotels,
    ...pool.mainDining,
    ...pool.cafeAndSnacks,
    ...pool.attractions,
  ];
  const lookup = new Map<string, Place>();
  for (const p of allPool) lookup.set(p.id, p);

  const draftContext = draft.days
    .map((d) => {
      return (
        `Day ${d.dayIndex}:\n` +
        d.assignments
          .map((a) => {
            const p = lookup.get(a.placeId);
            return `  [${a.slot}] ID:${a.placeId} | Name: ${p?.name || "UNKNOWN"} | Tags: [${p?.tags.join(",") || ""}] | Note: "${a.note}"`;
          })
          .join("\n")
      );
    })
    .join("\n\n");

  // Build meal context rõ ràng
  const mealContext: string[] = [];
  if (intent.mealPreferences.breakfast.length > 0)
    mealContext.push(`  Breakfast BẮT BUỘC: ${intent.mealPreferences.breakfast.join(", ")}`);
  if (intent.mealPreferences.lunch.length > 0)
    mealContext.push(`  Lunch BẮT BUỘC: ${intent.mealPreferences.lunch.join(", ")}`);
  if (intent.mealPreferences.dinner.length > 0)
    mealContext.push(`  Dinner BẮT BUỘC: ${intent.mealPreferences.dinner.join(", ")}`);
  if (intent.mealPreferences.general.length > 0)
    mealContext.push(`  Ý thích chung (KHÔNG BẮT BUỘC cho slot cụ thể): ${intent.mealPreferences.general.join(", ")}`);

  const prompt = `Bạn là CRITIC LỊCH TRÌNH DU LỊCH. Chỉ bắt lỗi có BẰNG CHỨNG RÕ RÀNG.

USER MESSAGE GỐC: "${userMessage}"
TRỌNG TÂM: ${intent.vibe}, ${intent.interests.join(", ")}
YÊU CẦU MÓN ĂN:
${mealContext.length > 0 ? mealContext.join("\n") : "  Không có yêu cầu cụ thể."}

DRAFT ITINERARY:
${draftContext}

═══ KIỂM TRA CÁC LỖI SAU ═══

1. slot_mismatch: Địa điểm hoàn toàn sai loại cho slot (VD: BBQ/Nhậu cho breakfast). Cafe cho breakfast là BÌNH THƯỜNG → KHÔNG bắt lỗi.

2. meal_preference_mismatch: Kiểm tra TỪNG bữa ăn xem có vi phạm yêu cầu BẮT BUỘC không.
   CÁC BỮA ĂN CÓ YÊU CẦU BẮT BUỘC:
${mealContext.length > 0 ? mealContext.join("\n") : "   Không có."}
   VÍ DỤ:
   - Dinner BẮT BUỘC "lẩu/nướng" nhưng itinerary chọn "bún bò" hoặc "quán chay" → BẮT LỖI (severity: high).
   - Dinner BẮT BUỘC "lẩu/nướng" nhưng itinerary chọn "gà nướng" → OK vì "nướng" match.
   - Ý thích chung "ăn vặt" nhưng lunch chọn "cơm" → KHÔNG bắt lỗi (general ≠ slot requirement).
   Kiểm tra bằng cách: So sánh tên quán + tags với yêu cầu BẮT BUỘC. Nếu không có từ khóa nào khớp → BẮT LỖI.

3. requirement_drift: Lịch trình lệch NGHIÊM TRỌNG so với focus. Không suy diễn! Nếu user muốn "chụp hình" thì vườn hoa, bảo tàng nghệ thuật, hồ đều hợp lý.

4. schedule_issue: CHỈ bắt khi có bằng chứng rõ ràng từ metadata (tags chứa "outdoor", "garden", "farm" kết hợp với slot 20:00+).

5. description_mismatch: Note mô tả sai hoàn toàn so với tên địa điểm.

═══ NGUYÊN TẮC VÀNG ═══
THÀ SÓT LỖI CÒN HƠN BẮT OAN (False Positive).
NHƯNG: meal_preference_mismatch với yêu cầu BẮT BUỘC PHẢI được bắt. Đây là lỗi nghiêm trọng.
Ý thích chung (general) KHÔNG phải hard requirement cho bất kỳ slot nào.

Trả về JSON:
{
  "valid": true_hoặc_false,
  "issues": []
}`;

  try {
    const raw = await callLLMForJSON<any>(prompt);

    // Schema hardening: normalize each issue
    const validTypes = new Set([
      "slot_mismatch",
      "meal_preference_mismatch",
      "requirement_mismatch",
      "requirement_drift",
      "schedule_issue",
      "description_mismatch",
    ]);
    const validSeverities = new Set(["high", "medium", "low"]);

    const rawIssues = Array.isArray(raw.issues) ? raw.issues : [];
    const issues: CriticIssue[] = rawIssues
      .filter(
        (i: any) =>
          i &&
          typeof i === "object" &&
          typeof i.reason === "string" &&
          i.reason.length > 0
      )
      .map((i: any): CriticIssue => ({
        dayIndex: typeof i.dayIndex === "number" ? i.dayIndex : (typeof i.day === "number" ? i.day : 0),
        slot: typeof i.slot === "string" ? i.slot : "unknown",
        placeId: typeof i.placeId === "string" ? i.placeId : "",
        type: validTypes.has(i.type) ? i.type : "requirement_drift",
        severity: validSeverities.has(i.severity) ? i.severity : "medium",
        reason: i.reason,
      }));

    return {
      valid: issues.length === 0,
      issues,
    };
  } catch {
    return { valid: true, issues: [] };
  }
}

// ============================================================
// Bước 5: Backend Repair & Hard Validator
// ============================================================

function checkSemanticSafe(place: Place, slot: SlotType): boolean {
  const tags = place.tags.map((t) => t.toLowerCase());
  const name = place.name.toLowerCase();

  if (slot === "breakfast") {
    // Cấm quán nhậu/bar/BBQ cho bữa sáng
    const blocked = ["nhậu", "bar", "pub", "beer", "nightlife", "bbq", "nướng", "hải sản", "lẩu"];
    if (blocked.some((b) => tags.includes(b) || name.includes(b))) return false;
  }

  if (slot === "lunch" || slot === "dinner") {
    // Cấm quán ăn sáng cho bữa chính
    if (tags.includes("breakfast") || tags.includes("ăn sáng")) return false;
  }

  return true;
}

function validateAndRepair(
  draft: LLMResponse,
  pool: PlacePool,
  templates: DayTemplate[],
  intent: ExtractedIntent,
  criticIssues: CriticIssue[]
) {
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
  let llmFilled = 0;
  let backendFilled = 0;
  let skippedSlots = 0;
  let hallucinations = 0;
  let criticCaught = 0;
  let hardCaught = 0;
  let plannerTotal = 0;
  let plannerValid = 0;
  let plannerDuplicate = 0;
  let plannerHallucinated = 0;
  let plannerSemanticHard = 0;
  const plannerSelectionRate = () =>
    plannerTotal > 0 ? Number(((plannerValid / plannerTotal) * 100).toFixed(1)) : 0;

  const finalDays: FinalDay[] = [];
  const unmetRequirements = new Set<string>();

  for (const template of templates) {
    const rawDay = (draft.days || []).find((d) => d.dayIndex === template.dayIndex);
    const activities: FinalActivity[] = [];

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
            // Hallucination: ID không tồn tại trong pool
            errors.push(
              `Hard Validator loại Ngày ${template.dayIndex}/${slotDef.slot}: Hallucination (ID không có trong pool)`
            );
            hallucinations++;
            hardCaught++;
            plannerHallucinated++;
            place = undefined;
          } else if (usedIds.has(place.id)) {
            // Duplicate
            errors.push(
              `Hard Validator loại Ngày ${template.dayIndex}/${slotDef.slot}: Trùng lặp ID`
            );
            plannerDuplicate++;
            hardCaught++;
            place = undefined;
          } else if (!checkSemanticSafe(place, slotDef.slot)) {
            // Hard semantic rule
            errors.push(
              `Hard Validator loại Ngày ${template.dayIndex}/${slotDef.slot}: Sai ngữ nghĩa cứng (${place.name})`
            );
            plannerSemanticHard++;
            hardCaught++;
            place = undefined;
          } else {
            const slotSpecificPrefs = getSlotSpecificPrefs(intent, slotDef.slot);
            const hasSpecificRequirement = slotSpecificPrefs.length > 0;
            const requirementMatches = hasSpecificRequirement
              ? candidateMatchesAnyPreference(place, slotSpecificPrefs)
              : true;
            if (!requirementMatches) {
              errors.push(
                `Hard Validator loại Ngày ${template.dayIndex}/${slotDef.slot}: Không khớp yêu cầu slot (${place.name})`
              );
              hardCaught++;
              place = undefined;
            } else {
              // PASS!
              usedIds.add(place.id);
              note = assignment.note || "";
              llmFilled++;
              plannerValid++;
            }
          }
        }
      }

      // === Phase 2: Backend Fallback (Strict Semantic) ===
      if (!place && slotDef.required) {
        filledBy = "backend_fallback";

        // Lấy candidates còn lại (chưa dùng + semantic safe)
        const sourcePlaces =
          slotDef.source === "mainDining"
            ? pool.mainDining
            : slotDef.source === "cafeAndSnacks"
              ? pool.cafeAndSnacks
              : pool.attractions;

        let available = sourcePlaces.filter(
          (c) => !usedIds.has(c.id) && checkSemanticSafe(c, slotDef.slot)
        );

        // Xác định slot-specific preferences (CHỈ cho đúng slot này)
        let slotSpecificPrefs: string[] = [];
        if (slotDef.slot === "breakfast") slotSpecificPrefs = intent.mealPreferences.breakfast;
        if (slotDef.slot === "lunch") slotSpecificPrefs = intent.mealPreferences.lunch;
        if (slotDef.slot === "dinner") slotSpecificPrefs = intent.mealPreferences.dinner;
        // general prefs KHÔNG áp dụng làm hard filter cho bất kỳ slot cụ thể nào

        const hasSlotSpecificPref = slotSpecificPrefs.length > 0;
        const prefsLower = slotSpecificPrefs.map((p) => p.toLowerCase());

        let fallback: Place | undefined;

        if (hasSlotSpecificPref) {
          // Level 1: Exact match với slot-specific requirement
          const exact = available.filter((c) =>
            prefsLower.some((pref) => textOf(c).includes(pref))
          );
          if (exact.length > 0) {
            fallback = exact[0];
            note = "Backend sửa (Khớp món ưu tiên)";
          }
          // NẾU user yêu cầu cụ thể cho slot này mà không tìm thấy → UNMET, KHÔNG lấy generic
        } else {
          // Level 2: Generic safe fallback (user không có yêu cầu đặc biệt cho slot này)
          if (available.length > 0) {
            fallback = available[0];
            note = "Backend sửa (An toàn)";
          }
        }

        if (fallback) {
          place = fallback;
          usedIds.add(place.id);
          backendFilled++;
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
        activities.push({
          time: slotDef.time,
          slot: slotDef.slot,
          placeId: place.id,
          note,
          filledBy,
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

    // avgPriceVnd = Estimated Price Per Person. Total = price * people.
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

  return {
    days: finalDays,
    errors,
    unmetRequirements: Array.from(unmetRequirements),
    stats: {
      plannerTotal,
      plannerValid,
      plannerHallucinated,
      plannerDuplicate,
      plannerSemanticHard,
      llmFilled,
      backendFilled,
      skippedSlots,
      hallucinations,
      criticCaught,
      hardCaught,
      plannerSelectionRate: plannerSelectionRate(),
    },
  };
}

// ============================================================
// Pipeline chính
// ============================================================

export async function generateTripPlan(req: TripRequest): Promise<PlannerResult> {
  // Step 1: Intent
  console.log("🧠 [LLM #1] Intent...");
  const rawIntent = await extractIntent(req.message);
  const intent: ExtractedIntent = {
    city: req.city || rawIntent.city,
    days: req.days || rawIntent.days,
    people: req.people || rawIntent.people,
    budget: (req.budget && ["low", "medium", "high"].includes(req.budget)
      ? req.budget
      : rawIntent.budget) as "low" | "medium" | "high",
    interests: req.interests || rawIntent.interests,
    mealPreferences: rawIntent.mealPreferences,
    vibe: rawIntent.vibe,
  };
  console.log("   →", JSON.stringify(intent, null, 2));

  // Step 2: Pool
  console.log("🗄️  [DB] Pool...");
  const pool = await buildPlacePool(intent);
  console.log(
    `   → H:${pool.hotels.length} M:${pool.mainDining.length} S:${pool.cafeAndSnacks.length} A:${pool.attractions.length}`
  );

  // Step 3: Planner
  console.log("✍️  [LLM #2] Planner...");
  const templates = buildDayTemplates(intent.days);
  const draftPlan = await runPlanner(intent, pool, templates);
  console.log("RAW PLANNER OUTPUT:");
  console.log(JSON.stringify(draftPlan, null, 2));

  // Step 4: Critic
  console.log("🧐 [LLM #3] Critic...");
  const criticResponse = await runCritic(req.message, intent, pool, draftPlan);
  const issues = Array.isArray(criticResponse.issues) ? criticResponse.issues : [];
  if (issues.length > 0) {
    console.log(`   → ${issues.length} issue(s) found`);
  } else {
    console.log("   → Clean draft!");
  }

  // Step 5: Repair & Validate
  console.log("🛡️  [Backend] Repair & Validate...");
  const { days, errors, stats, unmetRequirements } = validateAndRepair(
    draftPlan,
    pool,
    templates,
    intent,
    issues
  );

  // Detect intent-level unmet requirements
  const checkPrefs = (prefs: string[], mealName: string) => {
    for (const pref of prefs) {
      const prefLower = pref.toLowerCase();
      const hasInPool = pool.mainDining.some((p) => textOf(p).includes(prefLower));
      if (!hasInPool) {
        unmetRequirements.push(
          `Yêu cầu món "${pref}" (${mealName}): Không có trong database.`
        );
      }
    }
  };
  checkPrefs(intent.mealPreferences.breakfast, "Sáng");
  checkPrefs(intent.mealPreferences.lunch, "Trưa");
  checkPrefs(intent.mealPreferences.dinner, "Tối");
  checkPrefs(intent.mealPreferences.general, "Chung");

  const totalActivities = days.reduce((s, d) => s + d.activities.length, 0);
  console.log(
    `✅ Done: ${totalActivities} activities | Planner: selected=${stats.plannerTotal} valid=${stats.plannerValid} duplicate=${stats.plannerDuplicate} halluc=${stats.plannerHallucinated} semanticHard=${stats.plannerSemanticHard} | LLM:${stats.llmFilled} Backend:${stats.backendFilled} Skip:${stats.skippedSlots} | Critic:${stats.criticCaught} Hard:${stats.hardCaught} Halluc:${stats.hallucinations}`
  );

  return {
    intent,
    pool: {
      hotels: pool.hotels.length,
      mainDining: pool.mainDining.length,
      cafeAndSnacks: pool.cafeAndSnacks.length,
      attractions: pool.attractions.length,
    },
    itinerary: {
      title: draftPlan.title || `Chuyến đi ${intent.city}`,
      days,
      totalCost: days.reduce((s, d) => s + d.estimatedCost, 0),
      unmetRequirements,
      validationErrors: errors,
      stats,
    },
    criticIssues: issues,
  };
}

/**
 * Chat có context DB.
 */
export async function chatWithContext(
  message: string,
  history: Array<{ role: string; content: string }> = []
): Promise<string> {
  const places = await prisma.place.findMany({
    where: { city: "Đà Lạt" },
    take: 20,
  });
  const ctx = places
    .map((p) => `${p.name} (${p.category}, ${p.avgPriceVnd || 0}đ)`)
    .join("\n");
  return await callLLM(
    `Trợ lý du lịch. Gợi ý từ:\n${ctx}\n\nKhách: ${message}`
  );
}
