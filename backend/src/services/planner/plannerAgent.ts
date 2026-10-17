/**
 * Agent 2 — Planner (LLM)
 *
 * Nhận Candidate Pool và sinh lịch trình draft.
 * Closed-world: chỉ dùng placeId từ pool.
 * Anti-duplicate: mỗi placeId chỉ xuất hiện 1 lần.
 * Slot-specific meal preferences.
 */

import { Place } from "@prisma/client";
import { callLLMForJSON } from "../llmService";
import {
  ExtractedIntent,
  PlacePool,
  DayTemplate,
  LLMResponse,
  textOf,
} from "./types";
import { formatCityRhythmForPrompt } from "./cityProfiles";
import { formatCandidateWithFeatures } from "./poiEnricher";

function buildCandidateBlock(
  label: string,
  places: Place[],
  allPrefs: string[],
  mustVisitTerms: string[]
): string {
  if (places.length === 0) return "";
  const lines = places.map((p) => {
    const pText = textOf(p);
    const matchMeal = allPrefs.some((pref) => pText.includes(pref));
    const matchVisit = mustVisitTerms.some((term) => pText.includes(term));
    return formatCandidateWithFeatures(p, matchVisit, matchMeal);
  });
  return `  ${label} (${places.length} candidates):\n${lines.join("\n")}`;
}

export async function runPlanner(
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

  const mustVisitTerms = [
    ...(intent.mustVisitPlaces || []),
    ...(intent.activityPreferences?.evening || []),
    ...(intent.activityPreferences?.morning || []),
    ...(intent.activityPreferences?.afternoon || []),
  ].map((t) => t.toLowerCase());

  const poolBlock = [
    buildCandidateBlock("MAIN_DINING (cho lunch, dinner)", pool.mainDining, allPrefs, mustVisitTerms),
    buildCandidateBlock("CAFE_SNACK (cho breakfast, afternoon_snack)", pool.cafeAndSnacks, allPrefs, mustVisitTerms),
    buildCandidateBlock("ATTRACTIONS (cho morning/afternoon/evening activity)", pool.attractions, allPrefs, mustVisitTerms),
  ]
    .filter(Boolean)
    .join("\n\n");

  const slotDesc = templates
    .map(
      (t) =>
        `Ngày ${t.dayIndex}:\n` +
        t.slots
          .map((s) => `    ${s.slot} (${s.time}) ← ${s.source.toUpperCase()}${s.required ? " [BẮT BUỘC]" : " [Tùy chọn]"}`)
          .join("\n")
    )
    .join("\n");

  const notes: string[] = [];
  if (intent.mealPreferences.dinner.length > 0)
    notes.push(`Dinner PHẢI là: ${intent.mealPreferences.dinner.join(", ")}`);
  if (intent.mealPreferences.lunch.length > 0)
    notes.push(`Lunch PHẢI là: ${intent.mealPreferences.lunch.join(", ")}`);
  if (intent.mealPreferences.breakfast.length > 0)
    notes.push(`Breakfast PHẢI là: ${intent.mealPreferences.breakfast.join(", ")}`);
  if (intent.activityPreferences?.evening?.length > 0)
    notes.push(`Buổi tối (evening_activity) PHẢI là: ${intent.activityPreferences.evening.join(", ")}`);
  if (intent.mustVisitPlaces?.length > 0)
    notes.push(`Địa điểm BẮT BUỘC ghé thăm: ${intent.mustVisitPlaces.join(", ")}`);
  if (intent.dietaryRestrictions?.length > 0)
    notes.push(`RÀNG BUỘC ĂN UỐNG: ${intent.dietaryRestrictions.join(", ")}. TUYỆT ĐỐI KHÔNG chọn quán thuộc danh mục cấm này!`);

  const expectedDaysSkeleton = templates
    .map((t) => {
      const slotList = t.slots
        .map(
          (s) =>
            `        {"slot": "${s.slot}", "placeId": "COPY_EXACT_ID_FROM_POOL", "note": "ghi chú ngắn 5 từ"}`
        )
        .join(",\n");
      return `    {\n      "dayIndex": ${t.dayIndex},\n      "theme": "Chủ đề Ngày ${t.dayIndex}",\n      "assignments": [\n${slotList}\n      ]\n    }`;
    })
    .join(",\n");

  const prompt = `BẠN LÀ HỆ THỐNG ĐIỀN LỊCH TRÌNH DU LỊCH. BẠN KHÔNG CÓ KIẾN THỨC NÀO NGOÀI CANDIDATE POOL.

═══ THÔNG TIN CHUYẾN ĐI ═══
Thành phố: ${intent.city}
Số ngày: ${intent.days} ngày (BẮT BUỘC PHẢI LẬP ĐỦ CẢ ${intent.days} NGÀY)
Vibe: ${intent.vibe}
Focus: ${intent.interests.join(", ") || "không cụ thể"}
${notes.length > 0 ? "Yêu cầu bắt buộc từ du khách:\n" + notes.map((n) => `  * ${n}`).join("\n") : ""}

${formatCityRhythmForPrompt(intent.city)}

═══ CANDIDATE POOL (NGUỒN DỮ LIỆU DUY NHẤT ĐƯỢC PHÉP DÙNG) ═══
${poolBlock}

═══ KHUNG LỊCH TRÌNH YÊU CẦU ═══
${slotDesc}

═══ CÁC QUY TẮC BẮT BUỘC (RẤT QUAN TRỌNG) ═══
1. ĐẦY ĐỦ ${intent.days} NGÀY: Chuyến đi kéo dài ${intent.days} ngày.
   Mảng "days" trong JSON BẮT BUỘC PHẢI CÓ ĐỦ ${intent.days} PHẦN TỬ (dayIndex: 1, 2, ..., ${intent.days}).
   TUYỆT ĐỐI KHÔNG ĐƯỢC CHỈ SINH 1 NGÀY RỒI DỪNG LẠI!
2. ĐIỀN TẤT CẢ CÁC SLOT: Mỗi ngày phải điền đầy đủ các slot đã chỉ định trong KHUNG LỊCH TRÌNH.
3. CLOSED WORLD: Chỉ được sao chép chính xác placeId CÓ TRONG CANDIDATE POOL. Tuyệt đối không tự bịa ID.
4. ĐÚNG NGUỒN CỦA SLOT:
   - breakfast, afternoon_snack ← lấy từ CAFE_SNACK.
   - lunch, dinner ← lấy từ MAIN_DINING (Bữa chính no bụng).
   - morning_activity, afternoon_activity, evening_activity ← lấy từ ATTRACTIONS.
5. BẢO TOÀN YÊU CẦU CỦA USER:
   - Không tự thêm một địa điểm cố định vào lịch trình. Chỉ chọn địa điểm có
     trong yêu cầu của khách hoặc từ candidate pool theo sở thích tổng quát.
   - Không lặp lại các địa điểm khác trong chuyến đi (mỗi quán ăn/điểm tham quan chỉ đi 1 lần, trừ điểm user yêu cầu lặp lại).
6. PHÙ HỢP KHUNG GIỜ VÀNG (BEST TIME & CITY RHYTHM):
   - Chú ý nhãn [Khung giờ vàng: Sáng/Chiều/Tối] trong Candidate Pool để xếp địa điểm vào đúng slot.
   - Địa điểm có Khung giờ vàng [Tối] (Chợ đêm, Cầu Rồng, Bar, Dạo cầu...) PHẢI xếp vào evening_activity hoặc dinner. TUYỆT ĐỐI KHÔNG xếp vào buổi sáng!
   - Địa điểm có Khung giờ vàng [Sáng] (Săn mây, Tắm biển...) ưu tiên xếp vào morning_activity.

═══ OUTPUT FORMAT (CHỈ TRẢ VỀ JSON THUẦN, KHÔNG MARKDOWN, ĐỦ ${intent.days} NGÀY) ═══
{
  "thoughtProcess": {
    "intentAnalysis": "Tóm tắt: ${intent.days} ngày, các yêu cầu đặc biệt của khách",
    "selfReviewNotes": "Tự rà soát: Đã điền đủ ${intent.days} ngày chưa? Các slot bắt buộc đã có đúng ID chưa?"
  },
  "title": "Tên chuyến đi hấp dẫn ngắn gọn",
  "days": [
${expectedDaysSkeleton}
  ]
}`;

  try {
    return await callLLMForJSON<LLMResponse>(prompt);
  } catch (err: any) {
    console.error(`❌ [PlannerAgent] Lỗi gọi LLM hoặc parse JSON: ${err?.message}`);
    return { title: `Chuyến đi ${intent.city}`, days: [] };
  }
}
