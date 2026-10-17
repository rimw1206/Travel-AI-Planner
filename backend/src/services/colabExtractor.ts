/**
 * Colab Extractor — Gọi model Qwen3-4B fine-tuned (QLoRA) đang chạy trên Colab
 * qua endpoint /extract của Gradio (notebook "Travel_LLM (1).ipynb").
 *
 * Hợp đồng JSON (khớp notebook train):
 *   Thiếu dữ liệu: { is_complete: false, missing_fields: [...], ask_user: "..." }
 *   Đủ dữ liệu:    { is_complete: true, city, days, mealPreferences? }
 *
 * Bắt buộc set COLAB_LLM_URL trong .env (link Gradio share của notebook).
 * Khi Colab không truy cập được → ColabUnavailableError (không im lặng fallback).
 */
import { jsonrepair } from "jsonrepair";

export interface ExtractResult {
  is_complete: boolean;
  missing_fields?: string[];
  ask_user?: string;
  city?: string;
  days?: number;
  mealPreferences?: Record<string, string[]>;
  preferences?: string[];
}

/** Colab chưa chạy / không truy cập được (thường do tắt runtime). */
export class ColabUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ColabUnavailableError";
  }
}

/** Model trả JSON không đọc được / sai hợp đồng. */
export class ExtractParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ExtractParseError";
  }
}

const COLAB_URL = process.env.COLAB_LLM_URL || "";
let cachedClient: any = null;

async function getClient() {
  if (!COLAB_URL) {
    throw new ColabUnavailableError("COLAB_LLM_URL chưa được set trong backend/.env");
  }
  if (cachedClient) return cachedClient;
  try {
    const { client } = await import("@gradio/client");
    cachedClient = await client(COLAB_URL);
    return cachedClient;
  } catch (err: any) {
    throw new ColabUnavailableError(
      `Không kết nối được Colab (${COLAB_URL}): ${err?.message ?? err}`
    );
  }
}

/** Kiểm tra hợp đồng JSON — không tin model 100%. */
export function isValidPayload(payload: unknown): payload is ExtractResult {
  if (!payload || typeof payload !== "object") return false;
  const p = payload as Record<string, unknown>;
  if (typeof p.is_complete !== "boolean") return false;
  if (p.is_complete) {
    return Boolean(p.city) && typeof p.days === "number";
  }
  return Boolean(p.ask_user);
}

const CITY_NAMES = ["Đà Lạt", "Đà Nẵng", "Nha Trang", "Huế", "Hội An", "Hà Nội"];

const DAY_COUNT_RE = /(\d+)\s*(?:ngày|ngay|đêm|dem|n\b)/i;

function norm(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/đ/g, "d")
    .trim();
}

function cityFromMessage(message: string): string | null {
  const n = norm(message);
  for (const city of CITY_NAMES) {
    if (n.includes(norm(city))) return city;
  }
  return null;
}

/**
 * Heuristic — QUYỀN THẨM QUYỀT cho city/days: chỉ tin những gì CÓ THẬT trong câu
 * (regex số ngày + bảng alias thành phố). Model1.ipynb chỉ có /chat và có thể
 * echo lại JSON ví dụ trong prompt → KHÔNG được để model đè lên số ngày.
 */
export function heuristicExtract(message: string): ExtractResult {
  const city = cityFromMessage(message);
  const dayMatch = message.match(DAY_COUNT_RE);
  const days = dayMatch ? parseInt(dayMatch[1], 10) : 0;

  const missing_fields: string[] = [];
  if (!city) missing_fields.push("city");
  if (!days) missing_fields.push("days");

  if (missing_fields.length > 0) {
    return {
      is_complete: false,
      ...(city ? { city } : {}),
      ...(days ? { days } : {}),
      missing_fields,
      ask_user: !days
        ? "Bạn đi mấy ngày vậy ạ?"
        : "Bạn muốn đi thành phố nào?",
    };
  }
  return { is_complete: true, city: city!, days };
}

/** Parse 1 chuỗi text (từ /chat hoặc /extract) thành payload hợp đồng. */
function parsePayload(text: string): ExtractResult | null {
  const trimmed = text.trim();
  let jsonStr = trimmed;
  // Bóc ```json ... ``` nếu model bọc lại
  const fenced = jsonStr.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
  if (fenced) jsonStr = fenced[1];
  // Cắt từ { đầu tiên đến } cuối cùng
  const start = jsonStr.indexOf("{");
  const end = jsonStr.lastIndexOf("}");
  if (start !== -1 && end > start) jsonStr = jsonStr.slice(start, end + 1);

  for (const candidate of [jsonStr, safeRepair(jsonStr)]) {
    if (!candidate) continue;
    try {
      const payload = JSON.parse(candidate);
      if (isValidPayload(payload)) return payload;
    } catch {
      /* thử chuỗi tiếp */
    }
  }
  return null;
}

function safeRepair(text: string): string | null {
  try {
    return jsonrepair(text);
  } catch {
    return null;
  }
}

/** Prompt yêu cầu model1.ipynb (/chat) trả đúng hợp đồng JSON. */
function extractPrompt(message: string): string {
  return `Bạn là bộ bóc tách thông tin du lịch. Câu của khách: "${message}"
Trả về JSON KHÔNG markdown, theo đúng 1 trong 2 dạng:
- Đủ: {"is_complete": true, "city": "tên thành phố", "days": <số ngày>}
- Thiếu: {"is_complete": false, "missing_fields": ["city" và/hoặc "days"], "ask_user": "câu hỏi hỏi lại khách"}
Chỉ lấy thông tin CÓ THẬT trong câu. Không bịa số ngày.`;
}

/**
 * Gọi model trên Colab để bóc tách {city, days, ...} hoặc câu hỏi hỏi lại.
 *
 * Thứ tự thử (model1.ipynb compatibility):
 *  1. endpoint /extract (notebook có extract riêng — nếu có)
 *  2. endpoint /chat với prompt hợp đồng (model1.ipynb — ChatInterface)
 *  3. heuristic rule (Colab tắt / parse hỏng) — KHÔNG throw ColabUnavailableError
 */
export async function extractTripInfo(message: string): Promise<ExtractResult> {
  // Heuristic LUÔN tính trước — days chỉ tin từ regex trong câu (chống model bịa)
  const heur = heuristicExtract(message);
  if (heur.is_complete) return heur;

  let app: any;
  try {
    app = await getClient();
  } catch (err) {
    console.warn(`⚠️  [Extract] Colab không truy cập được, dùng heuristic: ${(err as Error).message}`);
    return heur;
  }

  // Thử model để lấy city (khi heuristic thiếu) hoặc câu ask_user tự nhiên hơn.
  // DAYS KHÔNG BAO GIỜ lấy từ model — model1.ipynb echo JSON ví dụ / bịa số ngày.
  let model: ExtractResult | null = null;
  try {
    const result = await app.predict("/extract", [message]);
    const raw = Array.isArray(result.data) ? result.data[0] : result.data;
    model = typeof raw === "string" ? parsePayload(raw) : isValidPayload(raw) ? raw : null;
  } catch {
    try {
      const result = await app.predict("/chat", [extractPrompt(message), []]);
      const raw = Array.isArray(result.data) ? result.data[0] : result.data;
      const text = typeof raw === "string" ? raw : String(raw ?? "");
      model = parsePayload(text);
    } catch (err: any) {
      console.warn(`⚠️  [Extract] Model không phản hồi (${err?.message ?? err}) → heuristic`);
    }
  }

  const dayMatch = message.match(DAY_COUNT_RE);
  const days = dayMatch ? parseInt(dayMatch[1], 10) : 0;
  // City: heuristic đã có thì dùng; thiếu mới nhận từ model (model vẫn bịa được
  // city lạ → pipeline sẽ bắt lỗi CityDataUnavailableError 422 nếu city không có data)
  const city = heur.city ?? (model?.is_complete ? model.city ?? null : null);

  if (city && days) {
    return { is_complete: true, city, days };
  }

  const missing_fields = [...(!city ? ["city"] : []), ...(!days ? ["days"] : [])];
  return {
    is_complete: false,
    ...(city ? { city } : {}),
    ...(days ? { days } : {}),
    missing_fields,
    ask_user:
      model?.ask_user ??
      (!days ? "Bạn đi mấy ngày vậy ạ?" : "Bạn muốn đi thành phố nào?"),
  };
}