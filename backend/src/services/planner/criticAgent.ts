/**
 * Agent 3 — Critic (Thuần Semantic)
 *
 * Kiểm tra draft itinerary về mặt ngữ nghĩa.
 * KHÔNG kiểm tra duplicate/hallucination (để Hard Validator lo).
 * KHÔNG sửa lịch trình, chỉ báo cáo issues.
 */

import { Place } from "@prisma/client";
import { callLLMForJSON } from "../llmService";
import {
  ExtractedIntent,
  PlacePool,
  LLMResponse,
  CriticIssue,
  CriticResponse,
} from "./types";
import { resolvePlaceFromAssignment } from "./repairEngine";

export async function runCritic(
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

  const draftContext = draft.days
    .map((d) => {
      return (
        `Day ${d.dayIndex}:\n` +
        d.assignments
          .map((a) => {
            const p = resolvePlaceFromAssignment(a, allPool);
            return `  [${a.slot}] ID:${p?.id || a.placeId} | Name: ${p?.name || "UNKNOWN"} | Tags: [${p?.tags.join(",") || ""}] | Note: "${a.note}"`;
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
    const raw = await callLLMForJSON<any>(prompt, { maxTokens: 900, temperature: 0.1 });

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
