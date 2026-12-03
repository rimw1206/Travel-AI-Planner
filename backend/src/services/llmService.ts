/**
 * LLM Service — Kết nối Backend tới con Qwen 2.5 trên Colab (qua Gradio).
 * 
 * Hỗ trợ 2 chế độ:
 *  1. COLAB_LLM_URL đặt trong .env → gọi API tự động qua @gradio/client
 *  2. Không có URL → fallback sang Gemini (nếu có GEMINI_API_KEY)
 */

import { GoogleGenerativeAI } from "@google/generative-ai";
import { jsonrepair } from "jsonrepair";

function normalizeColabUrl(raw: string): string {
  let url = (raw || "").trim();
  if (!url) return "";
  if (/^hhttps:\/\//i.test(url)) {
    console.warn(`⚠️ [LLM] COLAB_LLM_URL bị dư chữ 'h' (${url}) -> Tự động sửa thành https://`);
    url = url.replace(/^hhttps:\/\//i, "https://");
  } else if (/^hhttp:\/\//i.test(url)) {
    url = url.replace(/^hhttp:\/\//i, "http://");
  }
  return url.replace(/\/+$/, "");
}

const COLAB_URL = normalizeColabUrl(process.env.COLAB_LLM_URL || "");
const GEMINI_KEY = process.env.GEMINI_API_KEY || "";
const ENABLE_GEMINI_LLM_FALLBACK =
  process.env.ENABLE_GEMINI_LLM_FALLBACK !== "false" &&
  process.env.LLM_PROVIDER !== "colab";
const GEMINI_LLM_MODEL = process.env.GEMINI_LLM_MODEL || process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
// LLM là dịch vụ bên ngoài: chỉ gửi prompt đã loại thông tin nhận dạng/secret.
// Có thể đặt LLM_PRIVACY_MODE=off khi chạy một model nội bộ đã được phê duyệt.
const LLM_PRIVACY_MODE = process.env.LLM_PRIVACY_MODE || "strict";
const LLM_MAX_PROMPT_CHARS = parseInt(process.env.LLM_MAX_PROMPT_CHARS || "24000", 10);

function sanitizePromptForLLM(prompt: string): string {
  if (LLM_PRIVACY_MODE === "off") return prompt;
  if (prompt.length > LLM_MAX_PROMPT_CHARS) {
    console.warn(`⚠️ [LLM Warning] Prompt vượt quá ${LLM_MAX_PROMPT_CHARS} ký tự (${prompt.length} chars). Đang cắt đuôi, có thể ảnh hưởng đến chỉ dẫn format.`);
  }
  return prompt
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "[email đã ẩn]")
    .replace(/(?<!\d)(?:\+?84|0)\d{9,10}(?!\d)/g, "[số điện thoại đã ẩn]")
    .replace(/\b(?:eyJ[a-zA-Z0-9_-]+\.){2}[a-zA-Z0-9_-]+\b/g, "[token đã ẩn]")
    .slice(0, Math.max(1_000, LLM_MAX_PROMPT_CHARS));
}

/**
 * Timeout cho từng lời gọi Gradio predict — link Gradio "connect" được nhưng
 * model trên Colab có thể chết/treo vô hạn. Không timeout → request /generate
 * treo mãi (đã gặp thực tế: 300s không phản hồi).
 */
const LLM_TIMEOUT_MS = parseInt(process.env.LLM_TIMEOUT_MS || "240000", 10);
const VLLM_SYSTEM_PROMPT = `Bạn là hệ thống backend xử lý dữ liệu và thiết kế lịch trình du lịch.
TUYỆT ĐỐI KHÔNG sinh thẻ <think> hay độc thoại suy nghĩ.
BẮT BUỘC chỉ trả về kết quả cuối cùng (JSON hoặc văn bản trả lời) ngay lập tức, không giải thích hay dẫn dắt.`;

export interface LLMCallOptions {
  /** Giới hạn đầu ra theo tác vụ để tránh một parser JSON sinh hàng nghìn token. */
  maxTokens?: number;
  temperature?: number;
}

// Dynamic import vì @gradio/client có thể chưa cài
let gradioClient: any = null;

function isVllmUrl(url: string): boolean {
  if (!url) return false;
  // Cloudflare Tunnel thường dùng cho vLLM, hoặc URL không chứa 'gradio.live'
  return url.includes("trycloudflare.com") || (!url.includes("gradio.live") && !url.includes("hf.space"));
}

let cachedVllmModelName: string | null = null;

async function getVllmModelName(baseUrl: string): Promise<string> {
  if (process.env.COLAB_MODEL_NAME) return process.env.COLAB_MODEL_NAME;
  if (cachedVllmModelName) return cachedVllmModelName;
  try {
    const res = await fetch(`${baseUrl}/v1/models`, {
      signal: AbortSignal.timeout(5000),
    });
    if (res.ok) {
      const data: any = await res.json();
      const firstModel = data?.data?.[0]?.id;
      if (firstModel) {
        cachedVllmModelName = firstModel;
        console.log(`🤖 vLLM tự động nhận diện model: ${firstModel}`);
        return firstModel;
      }
    }
  } catch {
    // fallback
  }
  return "Qwen/Qwen3-8B-AWQ";
}

async function callVLLM(prompt: string, options: LLMCallOptions = {}): Promise<string> {
  const baseUrl = COLAB_URL.replace(/\/+$/, "");
  const endpoint = `${baseUrl}/v1/chat/completions`;
  const modelName = await getVllmModelName(baseUrl);

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: modelName,
      // Qwen Instruct xử lý chỉ dẫn ổn định hơn khi ràng buộc đầu ra nằm ở
      // system message thay vì một khối user prompt rất dài.
      messages: [
        { role: "system", content: VLLM_SYSTEM_PROMPT },
        { role: "user", content: prompt },
      ],
      temperature: options.temperature ?? 0.2,
      max_tokens: options.maxTokens ?? 900,
      // Tắt chế độ thinking của Qwen 3 — giảm thời gian từ ~130s xuống ~30-40s
      chat_template_kwargs: { enable_thinking: false },
    }),
    signal: AbortSignal.timeout(LLM_TIMEOUT_MS),
  });

  if (!response.ok) {
    if (response.status === 404) {
      cachedVllmModelName = null; // Reset cache nếu model không tồn tại
    }
    const errorText = await response.text();
    console.error(`❌ [vLLM Error] HTTP ${response.status}:`, errorText);
    throw new Error(`vLLM HTTP ${response.status}: ${errorText.slice(0, 300)}`);
  }

  const data: any = await response.json();
  const choice = data?.choices?.[0];
  let text = choice?.message?.content;
  if (!text && choice?.message?.reasoning_content) {
    text = choice.message.reasoning_content;
  }
  if (choice?.finish_reason === "length") {
    console.warn(`⚠️ [vLLM Truncation] Output chạm giới hạn max_tokens (${options.maxTokens ?? 900}).`);
    if (!text || typeof text !== "string" || !text.trim()) {
      throw new Error(`vLLM output rỗng do chạm giới hạn max_tokens (${options.maxTokens ?? 900}).`);
    }
  }
  if (typeof text !== "string") {
    throw new Error("vLLM không trả về content hợp lệ trong choices[0].message");
  }
  // Loại bỏ các khối suy nghĩ <think>...</think> của các mô hình reasoning (như Qwen 3, QwQ, DeepSeek)
  if (text.includes("</think>")) {
    text = text.substring(text.indexOf("</think>") + 8).trim();
  } else if (text.startsWith("<think>")) {
    const codeBlock = text.indexOf("```");
    const firstBrace = text.indexOf("{");
    if (codeBlock !== -1) {
      text = text.substring(codeBlock).trim();
    } else if (firstBrace !== -1) {
      text = text.substring(firstBrace).trim();
    }
  }
  return text;
}

/**
 * Circuit breaker: sau 1 lần predict fail/timeout, bỏ qua Colab trong
 * COLAB_COOLDOWN_MS (mặc định 15s) — tránh mỗi request pipeline đều
 * "chờ 60s rồi mới fallback" khi model trên Colab đã chết.
 */
const COLAB_COOLDOWN_MS = parseInt(process.env.COLAB_COOLDOWN_MS || "15000", 10);
let colabFailUntil = 0;

async function getGradioClient() {
  if (!COLAB_URL) return null;
  if (Date.now() < colabFailUntil) return null; // đang cooldown — không thử Colab
  if (gradioClient) return gradioClient;
  try {
    const { client } = await import("@gradio/client");
    gradioClient = await Promise.race([
      client(COLAB_URL),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error(`Kết nối Colab quá ${LLM_TIMEOUT_MS}ms`)), LLM_TIMEOUT_MS)
      ),
    ]);
    console.log(`✅ LLM connected to Colab: ${COLAB_URL}`);
    return gradioClient;
  } catch (err: any) {
    console.warn(`⚠️  Không thể kết nối Colab (${COLAB_URL}): ${err.message}`);
    return null;
  }
}

// Gemini fallback (chỉ dùng cho LLM khi ENABLE_GEMINI_LLM_FALLBACK !== "false")
let geminiModel: any = null;
function getGeminiModel() {
  if (!ENABLE_GEMINI_LLM_FALLBACK) return null;
  if (geminiModel) return geminiModel;
  if (!GEMINI_KEY) return null;
  const genAI = new GoogleGenerativeAI(GEMINI_KEY);
  geminiModel = genAI.getGenerativeModel({
    model: GEMINI_LLM_MODEL,
    generationConfig: {
      maxOutputTokens: 8192,
      temperature: 0.4,
    },
  });
  return geminiModel;
}

/**
 * Gửi prompt tới LLM (Colab Qwen qua vLLM / Gradio, hoặc Gemini fallback).
 * Trả về chuỗi text thuần.
 */
export async function callLLM(prompt: string, options: LLMCallOptions = {}): Promise<string> {
  const safePrompt = sanitizePromptForLLM(prompt);

  // 1. Thử Colab (vLLM qua Cloudflare Tunnel hoặc Gradio)
  if (COLAB_URL && Date.now() >= colabFailUntil) {
    if (isVllmUrl(COLAB_URL)) {
      try {
        const text = await callVLLM(safePrompt, options);
        return text;
      } catch (err: any) {
        colabFailUntil = Date.now() + COLAB_COOLDOWN_MS;
        console.warn(
          `⚠️  vLLM call failed (${COLAB_URL}): ${err.message}. Dừng thử Colab ${Math.round(COLAB_COOLDOWN_MS / 1000)}s.${ENABLE_GEMINI_LLM_FALLBACK && GEMINI_KEY ? " Trying Gemini..." : " (Gemini LLM fallback đang tắt)"}`
        );
      }
    } else {
      const app = await getGradioClient();
      if (app) {
        try {
          const result = await Promise.race([
            app.predict("/chat", [safePrompt, []]),
            new Promise<never>((_, reject) =>
              setTimeout(() => reject(new Error(`Colab predict quá ${LLM_TIMEOUT_MS}ms (model treo?)`)), LLM_TIMEOUT_MS)
            ),
          ]);
          const data = result.data;
          return Array.isArray(data) ? data[0] : String(data);
        } catch (err: any) {
          colabFailUntil = Date.now() + COLAB_COOLDOWN_MS;
          console.warn(
            `⚠️  Colab call failed: ${err.message}. Dừng thử Colab ${Math.round(COLAB_COOLDOWN_MS / 1000)}s.${ENABLE_GEMINI_LLM_FALLBACK && GEMINI_KEY ? " Trying Gemini..." : " (Gemini LLM fallback đang tắt)"}`
          );
        }
      }
    }
  }

  // 2. Fallback Gemini
  const model = getGeminiModel();
  if (model) {
    const generationConfig: any = {};
    if (options.temperature !== undefined) generationConfig.temperature = options.temperature;
    if (options.maxTokens !== undefined) generationConfig.maxOutputTokens = options.maxTokens;

    const result = await model.generateContent({
      contents: [{ role: "user", parts: [{ text: safePrompt }] }],
      generationConfig: Object.keys(generationConfig).length > 0 ? generationConfig : undefined,
    });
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
export async function callLLMForJSON<T = any>(prompt: string, options: LLMCallOptions = {}): Promise<T> {
  let raw = await callLLM(prompt, options);

  // Loại bỏ tag suy nghĩ <think>...</think> nếu có
  if (raw.includes("</think>")) {
    raw = raw.substring(raw.indexOf("</think>") + 8).trim();
  } else if (raw.startsWith("<think>")) {
    const codeBlock = raw.indexOf("```");
    const firstBrace = raw.indexOf("{");
    if (codeBlock !== -1) {
      raw = raw.substring(codeBlock).trim();
    } else if (firstBrace !== -1) {
      raw = raw.substring(firstBrace).trim();
    }
  }

  // Bóc JSON ra khỏi markdown code block (nếu có)
  let jsonStr = raw.trim();
  const match = jsonStr.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
  if (match) jsonStr = match[1];
  jsonStr = jsonStr.trim();

  // 1. Thử parse nguyên bản
  try {
    return JSON.parse(jsonStr);
  } catch {
    // 2. Thử cắt từ { đầu tiên đến } cuối cùng
    const start = jsonStr.indexOf("{");
    const end = jsonStr.lastIndexOf("}");
    if (start !== -1 && end !== -1 && end > start) {
      try {
        return JSON.parse(jsonStr.slice(start, end + 1));
      } catch {
        // Tiếp tục thử jsonrepair
      }
    }

    // 3. Sử dụng jsonrepair để sửa lỗi cú pháp (trailing comma, unquoted key, unclosed quote/array, v.v.)
    try {
      const repaired = jsonrepair(jsonStr);
      return JSON.parse(repaired);
    } catch {
      if (start !== -1 && end !== -1 && end > start) {
        try {
          const repairedSlice = jsonrepair(jsonStr.slice(start, end + 1));
          return JSON.parse(repairedSlice);
        } catch {
          // Fall through
        }
      }
    }

    throw new Error(`LLM trả về không phải JSON hợp lệ:\n${raw.slice(0, 500)}`);
  }
}

export async function checkLLMStatus(): Promise<{
  available: boolean;
  provider: "colab" | "gemini" | "none";
  colabUrl?: string;
  geminiConfigured: boolean;
  message: string;
}> {
  const colabUrl = normalizeColabUrl(process.env.COLAB_LLM_URL || "");
  const geminiKey = process.env.GEMINI_API_KEY || "";
  const geminiLlmEnabled =
    process.env.ENABLE_GEMINI_LLM_FALLBACK !== "false" &&
    process.env.LLM_PROVIDER !== "colab";

  if (colabUrl) {
    if (isVllmUrl(colabUrl)) {
      try {
        const probeUrl = `${colabUrl}/health`;
        const res = await fetch(probeUrl, { signal: AbortSignal.timeout(4000) });
        if (res.ok) {
          return {
            available: true,
            provider: "colab",
            colabUrl,
            geminiConfigured: !!geminiKey,
            message: `Kết nối vLLM (Cloudflare Tunnel) thành công (${colabUrl})`,
          };
        }
      } catch (err: any) {
        // Probe thất bại -> thử fallback Gemini bên dưới
      }
    } else {
      try {
        const app = await getGradioClient();
        if (app) {
          return {
            available: true,
            provider: "colab",
            colabUrl,
            geminiConfigured: !!geminiKey,
            message: `Kết nối Colab LLM thành công (${colabUrl})`,
          };
        }
      } catch (err: any) {
        // Colab connection failed, check Gemini below
      }
    }
  }

  if (geminiKey && geminiLlmEnabled) {
    return {
      available: true,
      provider: "gemini",
      colabUrl: colabUrl || undefined,
      geminiConfigured: true,
      message: "Sử dụng Gemini API fallback",
    };
  }

  return {
    available: false,
    provider: "none",
    colabUrl: colabUrl || undefined,
    geminiConfigured: false,
    message: "Chưa cấu hình LLM (Colab URL hoặc GEMINI_API_KEY). Hệ thống đang chạy chế độ Heuristic Fallback.",
  };
}
