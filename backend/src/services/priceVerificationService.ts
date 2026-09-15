import { verifySelectedPlaces } from "../llm/priceVerifier";
import { prisma } from "../db/prismaClient";

// Cầu nối giữa Planning Engine và llm/priceVerifier.ts.
// CHỈ verify giá cho candidate đã chọn ở Preliminary Planning (mục 4.5).
export async function verifyPricesAndFetch(
  placeIds: string[]
): Promise<Record<string, number>> {
  await verifySelectedPlaces(placeIds);

  const places = await prisma.place.findMany({
    where: { id: { in: placeIds } },
    select: { id: true, avgPriceVnd: true },
  });

  return Object.fromEntries(
    places.filter((p) => p.avgPriceVnd !== null).map((p) => [p.id, p.avgPriceVnd as number])
  );
}
