import { prisma } from "../db/prismaClient";
import type { Place, PlaceCategory } from "@prisma/client";

// Recommendation Engine — weighted scoring, chọn Top-K. KHÔNG dùng LLM.
// Phân bổ ngân sách theo tỉ lệ kinh nghiệm (mục 4.3 trong docs/architecture.md):
export const BUDGET_ALLOCATION: Record<PlaceCategory, number> = {
  HOTEL: 0.4,
  RESTAURANT: 0.3,
  ATTRACTION: 0.15,
  ACTIVITY: 0.15,
};

export interface ScoredPlace extends Place {
  weightedScore: number;
}

// TODO: mở rộng trọng số theo preferences trích xuất từ LLM #1 (requestExtractor)
function scorePlace(place: Place, reasonablePriceVnd: number | undefined): number {
  let score = place.rating ?? 3;

  // Nếu có giá thật thì so giá thật; nếu chưa có thì fallback so priceLevel.
  if (reasonablePriceVnd && place.avgPriceVnd) {
    const ratio = place.avgPriceVnd / reasonablePriceVnd;
    score += ratio <= 1 ? 1 : ratio <= 1.3 ? 0 : -1;
  } else if (place.priceLevel) {
    score += place.priceLevel <= 2 ? 0.5 : -0.5;
  }

  return score;
}

export async function getTopKCandidates(params: {
  city: string;
  category: PlaceCategory;
  totalBudgetVnd?: number;
  k?: number;
}): Promise<ScoredPlace[]> {
  const { city, category, totalBudgetVnd, k = 20 } = params;

  const places = await prisma.place.findMany({ where: { city, category } });

  const reasonablePriceVnd = totalBudgetVnd
    ? Math.round(totalBudgetVnd * BUDGET_ALLOCATION[category])
    : undefined;

  const scored = places
    .map((place) => ({ ...place, weightedScore: scorePlace(place, reasonablePriceVnd) }))
    .sort((a, b) => b.weightedScore - a.weightedScore);

  return scored.slice(0, k);
}
