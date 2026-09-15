import { genAI, GEMINI_MODEL } from "./geminiClient";
import type { EditIntent } from "@prisma/client";

// LLM #1 (phần "phân loại ý định chỉnh sửa"): dùng khi người dùng chỉnh sửa lịch
// trình bằng ngôn ngữ tự nhiên (AI-based editing). Route kết quả tới
// Recommendation Engine (nếu cần địa điểm mới) hoặc Planning Engine (nếu chỉ sắp xếp lại).

export interface ClassifiedEdit {
  intent: EditIntent;
  targetPlaceName?: string;
  newBudgetVnd?: number;
  rawNote: string;
}

const responseSchema = {
  type: "object",
  properties: {
    intent: {
      type: "string",
      enum: ["ADD", "REMOVE", "REPLACE", "REOPTIMIZE_ROUTE", "ADJUST_BUDGET"],
    },
    targetPlaceName: { type: "string", nullable: true },
    newBudgetVnd: { type: "integer", nullable: true },
    rawNote: { type: "string" },
  },
  required: ["intent", "rawNote"],
};

export async function classifyEditIntent(userMessage: string): Promise<ClassifiedEdit> {
  const response = await genAI.models.generateContent({
    model: GEMINI_MODEL,
    contents: userMessage,
    config: {
      systemInstruction:
        "Phân loại ý định chỉnh sửa lịch trình du lịch của người dùng thành đúng 1 " +
        "trong 5 loại: ADD, REMOVE, REPLACE, REOPTIMIZE_ROUTE, ADJUST_BUDGET.",
      responseMimeType: "application/json",
      responseSchema,
    },
  });

  return JSON.parse(response.text ?? "{}") as ClassifiedEdit;
}
