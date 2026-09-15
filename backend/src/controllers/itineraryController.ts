import type { Request, Response } from "express";
import { extractTripRequest } from "../llm/requestExtractor";
import { explainFinalPlan } from "../llm/responseExplainer";
import { getTopKCandidates } from "../services/recommendationEngine";
import {
  buildPreliminaryPlan,
  buildFinalPlan,
  extractSelectedPlaceIds,
} from "../services/planningEngine";
import { verifyPricesAndFetch } from "../services/priceVerificationService";
import type { PlaceCategory } from "@prisma/client";

const CATEGORIES: PlaceCategory[] = ["HOTEL", "RESTAURANT", "ATTRACTION", "ACTIVITY"];

// Full pipeline: LLM#1 -> Recommendation Engine -> Preliminary Planning ->
// Price Verification -> Final Planning -> LLM#2. Xem sơ đồ mục 3 trong docs/architecture.md.
export async function createItinerary(req: Request, res: Response) {
  try {
    const { message } = req.body as { message: string };
    if (!message) {
      return res.status(400).json({ error: "Thiếu 'message' trong body." });
    }

    // LLM #1 — hiểu yêu cầu
    const request = await extractTripRequest(message);

    // Recommendation Engine — Top-K theo từng category
    const candidatesByCategory = Object.fromEntries(
      await Promise.all(
        CATEGORIES.map(async (category) => [
          category,
          await getTopKCandidates({
            city: request.city,
            category,
            totalBudgetVnd: request.totalBudgetVnd,
          }),
        ])
      )
    ) as Record<PlaceCategory, Awaited<ReturnType<typeof getTopKCandidates>>>;

    // Lượt 1 — Preliminary Planning (chưa áp budget)
    const preliminaryPlan = buildPreliminaryPlan({
      candidatesByCategory,
      days: request.days,
    });

    // Price Verification — CHỈ cho candidate đã chọn
    const selectedIds = extractSelectedPlaceIds(preliminaryPlan);
    const verifiedPrices = await verifyPricesAndFetch(selectedIds);

    // Lượt 2 — Final Planning (budget thật + trim value-for-money)
    const finalPlan = buildFinalPlan({
      preliminaryPlan,
      verifiedPricesByPlaceId: verifiedPrices,
      totalBudgetVnd: request.totalBudgetVnd ?? Number.MAX_SAFE_INTEGER,
      nights: Math.max(request.days - 1, 0),
      people: request.people,
    });

    // LLM #2 — diễn giải
    const days = Array.from({ length: request.days }, (_, i) => i + 1).map((dayIndex) => {
      const dayItems = finalPlan.items.filter((item) => item.dayIndex === dayIndex);
      return {
        dayIndex,
        items: dayItems,
        estimatedCostVnd: dayItems.reduce((sum, i) => sum + i.estimatedCostVnd, 0),
      };
    });

    const explanation = await explainFinalPlan({
      days,
      budgetSummary: finalPlan.budgetSummary,
    });

    res.json({ request, days, budgetSummary: finalPlan.budgetSummary, explanation });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Có lỗi khi tạo lịch trình." });
  }
}
