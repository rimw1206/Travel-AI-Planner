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

function buildCandidateBlock(label: string, places: Place[], allPrefs: string[]): string {
  if (places.length === 0) return "";
  const lines = places.map((p) => {
    const match = allPrefs.some((pref) => textOf(p).includes(pref));
    const star = match ? " ⭐" : "";
    return `    ${p.id}  "${p.name}"  [${p.tags.join(",")}]${star}`;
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

  const poolBlock = [
    buildCandidateBlock("MAIN_DINING (cho lunch, dinner)", pool.mainDining, allPrefs),
    buildCandidateBlock("CAFE_SNACK (cho breakfast, afternoon_snack)", pool.cafeAndSnacks, allPrefs),
    buildCandidateBlock("ATTRACTIONS (cho morning/afternoon/evening activity)", pool.attractions, allPrefs),
  ]
    .filter(Boolean)
    .join("\n\n");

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

═══ QUY TẮC CHỐNG TRÙNG LẶP (DUPLICATE PREVENTION) - RẤT QUAN TRỌNG ═══
Mỗi placeId chỉ được phép sử dụng TỐI ĐA MỘT LẦN trong toàn bộ lịch trình.
Trước khi chọn một ứng viên cho một khung giờ:
1. Kiểm tra xem placeId đó đã xuất hiện trong BẤT KỲ khung giờ hoặc ngày nào trước đó hay chưa.
2. Nếu đã xuất hiện, TUYỆT ĐỐI KHÔNG được chọn lại. Hãy chọn một ứng viên khác.
3. Nếu không còn ứng viên phù hợp nào chưa được sử dụng, trả về null cho khung giờ đó.

═══ ƯU TIÊN SLOT & NGỮ NGHĨA (SLOT PRIORITY & SEMANTICS) ═══
- Meal preferences are SLOT-SPECIFIC: Nếu user yêu cầu Dinner = ["lẩu", "nướng"], hãy DÀNH RIÊNG (reserve) các quán lẩu/nướng cho Dinner. TUYỆT ĐỐI KHÔNG dùng quán lẩu/nướng duy nhất cho Lunch.
- Breakfast: Phải là cafe, tiệm bánh, ăn nhẹ. KHÔNG BAO GIỜ chọn quán Bar, Pub, Nhậu, hoặc BBQ cho bữa sáng.

═══ CÁC QUY TẮC CƠ BẢN KHÁC ═══
1. CLOSED WORLD: Chỉ được dùng placeId CÓ TRONG CANDIDATE POOL. Không tự bịa ID.
2. ĐÚNG SOURCE: breakfast/snack ← CAFE_SNACK. lunch/dinner ← MAIN_DINING.
3. BỎ TRỐNG NẾU THIẾU: Nếu không có candidate phù hợp → KHÔNG điền (return null/bỏ qua slot).
4. Note: Tối đa 10 từ, mô tả ĐÚNG địa điểm được chọn.

═══ OUTPUT FORMAT (JSON, KHÔNG markdown) ═══
{
  "title": "Tên chuyến đi ngắn gọn",
  "days": [
    {
      "dayIndex": 1,
      "theme": "Chủ đề 3 từ",
      "assignments": [
        {"slot": "breakfast", "placeId": "COPY_EXACT_ID_FROM_POOL", "note": "10 từ"}
      ]
    }
  ]
}`;

  try {
    return await callLLMForJSON<LLMResponse>(prompt);
  } catch {
    return { title: `Chuyến đi ${intent.city}`, days: [] };
  }
}
