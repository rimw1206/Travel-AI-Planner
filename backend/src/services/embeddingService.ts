/**
 * Embedding Service — Sinh vector ngữ nghĩa bằng Google Gemini text-embedding-004 (768 chiều).
 * Miễn phí 100% qua Google AI Studio API Key.
 * Có cơ chế graceful fallback: Nếu chưa cấu hình Key hoặc offline -> trả về null để hệ thống dùng bộ lọc thường.
 */
import { GoogleGenerativeAI } from "@google/generative-ai";

let genAI: GoogleGenerativeAI | null = null;

function getClient(): GoogleGenerativeAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey) return null;
  if (!genAI) {
    genAI = new GoogleGenerativeAI(apiKey);
  }
  return genAI;
}

export function isEmbeddingAvailable(): boolean {
  return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0);
}

/**
 * Ghép thông tin địa điểm thành đoạn văn bản ngữ nghĩa hoàn chỉnh để tạo vector embedding.
 */
export function formatPlaceForEmbedding(place: {
  name: string;
  category: string;
  description?: string | null;
  tags?: string[];
  address?: string | null;
  details?: any;
}): string {
  const parts: string[] = [`Tên: ${place.name}`, `Loại hình: ${place.category}`];
  if (place.description && place.description.trim()) {
    parts.push(`Mô tả: ${place.description.trim()}`);
  }
  if (Array.isArray(place.tags) && place.tags.length > 0) {
    parts.push(`Đặc trưng/Tags: ${place.tags.join(", ")}`);
  }
  if (place.address && place.address.trim()) {
    parts.push(`Khu vực/Địa chỉ: ${place.address.trim()}`);
  }
  return parts.join(". ");
}

/**
 * Sinh vector 768 chiều cho một đoạn văn bản.
 * Hỗ trợ gemini-embedding-001 (và text-embedding-004) với outputDimensionality = 768.
 */
export async function generateEmbedding(text: string, retries: number = 3): Promise<number[] | null> {
  const client = getClient();
  if (!client) return null;

  const candidateModels = ["gemini-embedding-001", "text-embedding-004"];
  const cleanText = text.slice(0, 2048);

  for (const modelName of candidateModels) {
    for (let attempt = 1; attempt <= retries; attempt++) {
      try {
        const model = client.getGenerativeModel({ model: modelName });
        const result = await model.embedContent({
          content: { parts: [{ text: cleanText }], role: "user" },
          outputDimensionality: 768,
        } as any);

        if (result?.embedding?.values && result.embedding.values.length === 768) {
          return result.embedding.values;
        }
      } catch (err: any) {
        const isRateLimit = err?.status === 429 || (err?.message && err.message.includes("429"));
        if (isRateLimit && attempt < retries) {
          await new Promise((resolve) => setTimeout(resolve, attempt * 1200));
          continue;
        }
        // Thử model kế tiếp nếu model này không hỗ trợ
        break;
      }
    }
  }

  return null;
}

/**
 * Sinh vector hàng loạt (Batch) cho nhiều đoạn văn bản, hỗ trợ delay nhẹ tránh rate-limit.
 */
export async function generateBatchEmbeddings(
  texts: string[],
  batchSize: number = 5
): Promise<Array<number[] | null>> {
  const results: Array<number[] | null> = [];
  for (let i = 0; i < texts.length; i += batchSize) {
    const chunk = texts.slice(i, i + batchSize);
    const chunkPromises = chunk.map((t) => generateEmbedding(t));
    const chunkResults = await Promise.all(chunkPromises);
    results.push(...chunkResults);
    if (i + batchSize < texts.length) {
      await new Promise((resolve) => setTimeout(resolve, 800));
    }
  }
  return results;
}
