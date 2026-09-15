import { genAI, GEMINI_MODEL } from "./geminiClient";

// LLM #2: chỉ diễn giải kết quả cuối cùng của Final Planning bằng ngôn ngữ tự nhiên.
// KHÔNG tự tính toán lại chi phí/ngân sách — chỉ đọc budgetSummary đã có sẵn.

export interface FinalPlanResult {
  hotel?: { name: string; nights: number; estimatedCostVnd: number };
  days: Array<{ dayIndex: number; items: unknown[]; estimatedCostVnd: number }>;
  budgetSummary: {
    totalBudgetVnd: number;
    estimatedTotalCostVnd: number;
    isOverBudget: boolean;
    overBudgetByVnd: number;
  };
}

export async function explainFinalPlan(plan: FinalPlanResult): Promise<string> {
  const response = await genAI.models.generateContent({
    model: GEMINI_MODEL,
    contents: `Đây là kết quả lịch trình đã tính toán (JSON, coi là sự thật tuyệt đối,
không tự suy diễn thêm số liệu khác): ${JSON.stringify(plan)}

Hãy diễn giải bằng tiếng Việt tự nhiên: tóm tắt lịch trình theo ngày, và nếu
isOverBudget=true thì nêu rõ vượt bao nhiêu và gợi ý bớt hoạt động hoặc tăng ngân sách.`,
    config: {
      systemInstruction:
        "Bạn chỉ diễn giải dữ liệu JSON được cung cấp, không tự tính toán hay bịa " +
        "thêm số liệu về giá/ngân sách không có trong JSON.",
    },
  });

  return response.text ?? "";
}
