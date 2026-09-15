import { genAI, GEMINI_MODEL } from "./geminiClient";
import { prisma } from "../db/prismaClient";

// RUNTIME price verifier — dùng bởi services/priceVerificationService.ts.
// CHỈ chạy cho candidate đã thực sự lọt vào lịch trình sơ bộ (Preliminary Planning).
// Gemini + Google Search grounding để lấy giá thực tế. Ghi priceSource = GROUNDED_SEARCH.
// KHÔNG BAO GIỜ gọi hàm này cho toàn bộ Top-K hay toàn bộ dataset — xem mục 4.5/4.3
// trong docs/architecture.md.

const responseSchema = {
  type: "object",
  properties: {
    avgPriceVnd: { type: "integer" },
    sourceNote: { type: "string" },
  },
  required: ["avgPriceVnd"],
};

export async function verifyPlacePrice(place: {
  id: string;
  name: string;
  category: string;
  city: string;
}): Promise<number | null> {
  const response = await genAI.models.generateContent({
    model: GEMINI_MODEL,
    contents:
      `Tra cứu giá thực tế hiện tại (VNĐ) cho: "${place.name}" (${place.category}) ` +
      `tại ${place.city}. HOTEL = giá/đêm; còn lại = giá/lượt/người. Nếu không tìm ` +
      `được giá chính xác, ước lượng hợp lý dựa trên kết quả tìm kiếm gần nhất.`,
    config: {
      tools: [{ googleSearch: {} }],
      responseMimeType: "application/json",
      responseSchema,
    },
  });

  const parsed = JSON.parse(response.text ?? "{}") as { avgPriceVnd?: number };
  return parsed.avgPriceVnd ?? null;
}

export async function verifySelectedPlaces(placeIds: string[]): Promise<void> {
  const places = await prisma.place.findMany({ where: { id: { in: placeIds } } });

  for (const place of places) {
    const verified = await verifyPlacePrice(place);
    if (verified !== null) {
      await prisma.place.update({
        where: { id: place.id },
        data: {
          avgPriceVnd: verified,
          priceSource: "GROUNDED_SEARCH",
          priceUpdatedAt: new Date(),
        },
      });
    }
  }
}
