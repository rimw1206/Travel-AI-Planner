import { GoogleGenAI } from "@google/genai";
import { env } from "../config/env";

// Client Gemini dùng chung cho toàn bộ module llm/.
// LƯU Ý (kiến trúc đã chốt — xem docs/architecture.md mục 2 & 5):
//   - requestExtractor / intentClassifier / responseExplainer: KHÔNG cần grounding,
//     chỉ dùng responseSchema cho structured output.
//   - priceEstimator (offline): KHÔNG bật googleSearch grounding — chỉ đoán từ kiến
//     thức có sẵn, dùng để quét baseline cho cả dataset.
//   - priceVerifier (runtime): CÓ bật googleSearch grounding — CHỈ chạy cho candidate
//     đã thực sự lọt vào lịch trình sơ bộ (Preliminary Planning). Không bao giờ chạy
//     grounding cho toàn bộ dataset.
export const genAI = new GoogleGenAI({ apiKey: env.gemini.apiKey });

export const GEMINI_MODEL = env.gemini.model;
