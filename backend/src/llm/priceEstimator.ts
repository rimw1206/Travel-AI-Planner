import { genAI, GEMINI_MODEL } from "./geminiClient";
import { prisma } from "../db/prismaClient";

// OFFLINE price estimator — dùng bởi script `estimate:prices`.
// Gemini chỉ đoán từ kiến thức có sẵn, KHÔNG bật googleSearch grounding.
// Rẻ, nhanh, quét được cả dataset lớn — kết quả chỉ là baseline (không đủ tin cậy để
// tính ngân sách thật). Ghi priceSource = ESTIMATED_LLM.

const responseSchema = {
  type: "object",
  properties: {
    avgPriceVnd: { type: "integer" },
    confidence: { type: "string", enum: ["low", "medium", "high"] },
  },
  required: ["avgPriceVnd", "confidence"],
};

export async function estimatePriceOffline(place: {
  name: string;
  category: string;
  city: string;
  priceLevel: number | null;
}): Promise<number | null> {
  const response = await genAI.models.generateContent({
    model: GEMINI_MODEL,
    contents:
      `Ước lượng giá trung bình (VNĐ) cho: "${place.name}" (${place.category}) ` +
      `tại ${place.city}. priceLevel Google (1-4, có thể null): ${place.priceLevel}. ` +
      `HOTEL = giá/đêm; RESTAURANT/ATTRACTION/ACTIVITY = giá/lượt/người.`,
    config: {
      systemInstruction:
        "Chỉ dùng kiến thức có sẵn để ước lượng, KHÔNG tra cứu web. Đây chỉ là " +
        "baseline sơ bộ, không phải giá xác thực.",
      responseMimeType: "application/json",
      responseSchema,
      // Quan trọng: KHÔNG có tools: [{ googleSearch: {} }] ở đây — xem geminiClient.ts
    },
  });

  const parsed = JSON.parse(response.text ?? "{}") as { avgPriceVnd?: number };
  return parsed.avgPriceVnd ?? null;
}

export async function estimatePricesForAllPlaces(): Promise<void> {
  const places = await prisma.place.findMany({ where: { avgPriceVnd: null } });

  for (const place of places) {
    const estimated = await estimatePriceOffline({
      name: place.name,
      category: place.category,
      city: place.city,
      priceLevel: place.priceLevel,
    });

    if (estimated !== null) {
      await prisma.place.update({
        where: { id: place.id },
        data: {
          avgPriceVnd: estimated,
          priceSource: "ESTIMATED_LLM",
          priceUpdatedAt: new Date(),
        },
      });
      console.log(`[estimate] ${place.name} -> ${estimated.toLocaleString("vi-VN")} VNĐ`);
    }
  }
}
