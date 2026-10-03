/**
 * LLM Service — Kết nối Backend tới con Qwen 2.5 trên Colab (qua Gradio).
 * 
 * Hỗ trợ 2 chế độ:
 *  1. COLAB_LLM_URL đặt trong .env → gọi API tự động qua @gradio/client
 *  2. Không có URL → fallback sang Gemini (nếu có GEMINI_API_KEY)
 */

import { GoogleGenerativeAI } from "@google/generative-ai";

const COLAB_URL = process.env.COLAB_LLM_URL || "";
const GEMINI_KEY = process.env.GEMINI_API_KEY || "";

// Dynamic import vì @gradio/client có thể chưa cài
let gradioClient: any = null;

async function getGradioClient() {
  if (!COLAB_URL) return null;
  if (gradioClient) return gradioClient;
  try {
    const { client } = await import("@gradio/client");
    gradioClient = await client(COLAB_URL);
    console.log(`✅ LLM connected to Colab: ${COLAB_URL}`);
    return gradioClient;
  } catch (err: any) {
    console.warn(`⚠️  Không thể kết nối Colab (${COLAB_URL}): ${err.message}`);
    return null;
  }
}

// Gemini fallback
let geminiModel: any = null;
function getGeminiModel() {
  if (geminiModel) return geminiModel;
  if (!GEMINI_KEY) return null;
  const genAI = new GoogleGenerativeAI(GEMINI_KEY);
  geminiModel = genAI.getGenerativeModel({ model: "gemini-2.0-flash" });
  return geminiModel;
}

/**
 * Gửi prompt tới LLM (Colab Qwen hoặc Gemini fallback).
 * Trả về chuỗi text thuần.
 */
export async function callLLM(prompt: string): Promise<string> {
  // 1. Thử Colab trước
  const app = await getGradioClient();
  if (app) {
    try {
      const result = await app.predict("/chat", [prompt, []]);
      const data = result.data;
      return Array.isArray(data) ? data[0] : String(data);
    } catch (err: any) {
      console.warn(`⚠️  Colab call failed: ${err.message}. Trying Gemini...`);
    }
  }

  // 2. Fallback Gemini
  const model = getGeminiModel();
  if (model) {
    const result = await model.generateContent(prompt);
    return result.response.text();
  }

  throw new Error(
    "Không có LLM nào khả dụng. Hãy set COLAB_LLM_URL hoặc GEMINI_API_KEY trong file .env"
  );
}

/**
 * Gửi prompt và parse JSON từ response.
 * LLM có thể bọc JSON trong ```json ... ```, hàm này tự xử lý.
 */
export async function callLLMForJSON<T = any>(prompt: string): Promise<T> {
  const raw = await callLLM(prompt);

  // Bóc JSON ra khỏi markdown code block (nếu có)
  let jsonStr = raw.trim();
  const match = jsonStr.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
  if (match) jsonStr = match[1];
  jsonStr = jsonStr.trim();

  try {
    return JSON.parse(jsonStr);
  } catch {
    // LLM có thể trả text lẫn JSON. Tìm dấu { đầu tiên
    const start = jsonStr.indexOf("{");
    const end = jsonStr.lastIndexOf("}");
    if (start !== -1 && end !== -1 && end > start) {
      return JSON.parse(jsonStr.slice(start, end + 1));
    }
    throw new Error(`LLM trả về không phải JSON hợp lệ:\n${raw.slice(0, 500)}`);
  }
}
