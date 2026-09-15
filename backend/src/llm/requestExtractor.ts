import { genAI, GEMINI_MODEL } from "./geminiClient";

// LLM #1 (phần "hiểu yêu cầu"): parse yêu cầu lập kế hoạch bằng ngôn ngữ tự nhiên
// thành tham số có cấu trúc cho Recommendation/Planning Engine.
// Dùng responseSchema — KHÔNG grounding, KHÔNG tự tính toán ngân sách/giá.

export interface ExtractedTripRequest {
  city: string;
  days: number;
  people: number;
  totalBudgetVnd?: number;
  preferences: string[]; // vd: ["ẩm thực đường phố", "yên tĩnh", "gia đình có trẻ nhỏ"]
}

const responseSchema = {
  type: "object",
  properties: {
    city: { type: "string" },
    days: { type: "integer" },
    people: { type: "integer" },
    totalBudgetVnd: { type: "integer", nullable: true },
    preferences: { type: "array", items: { type: "string" } },
  },
  required: ["city", "days", "people", "preferences"],
};

export async function extractTripRequest(userMessage: string): Promise<ExtractedTripRequest> {
  const response = await genAI.models.generateContent({
    model: GEMINI_MODEL,
    contents: userMessage,
    config: {
      systemInstruction:
        "Bạn trích xuất tham số chuyến đi từ tin nhắn người dùng (tiếng Việt hoặc " +
        "tiếng Anh). Chỉ trả JSON đúng schema, không suy diễn giá cả hay gợi ý địa điểm.",
      responseMimeType: "application/json",
      responseSchema,
    },
  });

  return JSON.parse(response.text ?? "{}") as ExtractedTripRequest;
}
