/**
 * Agent 1 — Intent Extraction
 *
 * Trích xuất structured intent từ câu nói tự nhiên của user.
 * Phân biệt rõ: slot-specific requirements vs general preferences.
 * Không hallucinate vibe hay meal preferences.
 */

import { callLLMForJSON } from "../llmService";
import { ExtractedIntent } from "./types";

export async function extractIntent(message: string): Promise<ExtractedIntent> {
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

  // Normalize vibe — default to "tổng hợp" (neutral)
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
