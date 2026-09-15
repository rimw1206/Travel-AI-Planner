import type { ScoredPlace } from "./recommendationEngine";
import type { PlaceCategory } from "@prisma/client";

// Planning Engine — xếp lịch, gom cụm địa lý, budget validation. KHÔNG dùng LLM.
// Thực hiện pipeline 2 lượt build (mục 4.5 trong docs/architecture.md):
//   Lượt 1: buildPreliminaryPlan (budget = undefined, bỏ qua trim)
//   -> extractSelectedPlaceIds() -> verifySelectedPlaces() (ở priceVerificationService)
//   Lượt 2: buildFinalPlan (budget thật, áp trim theo value-for-money)

export interface PlannedItem {
  place: ScoredPlace;
  dayIndex: number;
  estimatedCostVnd: number;
}

export interface PreliminaryPlan {
  items: PlannedItem[];
}

export interface FinalPlan {
  items: PlannedItem[];
  budgetSummary: {
    totalBudgetVnd: number;
    estimatedTotalCostVnd: number;
    isOverBudget: boolean;
    overBudgetByVnd: number;
  };
}

// --- Lượt 1: Preliminary Planning ---
// CHỈ dùng ranking score, category, geographic clustering, ràng buộc thời gian.
// KHÔNG dùng avgPriceVnd để loại candidate.
export function buildPreliminaryPlan(params: {
  candidatesByCategory: Record<PlaceCategory, ScoredPlace[]>;
  days: number;
  itemsPerDay?: number;
}): PreliminaryPlan {
  const { candidatesByCategory, days, itemsPerDay = 4 } = params;
  const items: PlannedItem[] = [];

  // TODO: thay bằng geographic clustering thật (vd. k-means theo lat/lng theo ngày).
  // Đây là placeholder round-robin đơn giản để pipeline chạy end-to-end.
  const pool: ScoredPlace[] = [
    ...candidatesByCategory.HOTEL.slice(0, 1),
    ...candidatesByCategory.RESTAURANT,
    ...candidatesByCategory.ATTRACTION,
    ...candidatesByCategory.ACTIVITY,
  ];

  let dayIndex = 1;
  let countInDay = 0;
  for (const place of pool) {
    items.push({
      place,
      dayIndex: place.category === "HOTEL" ? 1 : dayIndex,
      // Chưa có giá xác thực (GROUNDED_SEARCH) ở bước này -> tạm dùng estimate/priceLevel.
      estimatedCostVnd: place.avgPriceVnd ?? 0,
    });

    if (place.category !== "HOTEL") {
      countInDay += 1;
      if (countInDay >= itemsPerDay) {
        countInDay = 0;
        dayIndex = Math.min(dayIndex + 1, Math.max(days - 1, 1)); // số đêm = days - 1
      }
    }
  }

  return { items };
}

// Chỉ lấy ID candidate THỰC SỰ lọt vào lịch trình sơ bộ, để verify giá (mục 4.5).
export function extractSelectedPlaceIds(plan: PreliminaryPlan): string[] {
  return [...new Set(plan.items.map((item) => item.place.id))];
}

// --- Lượt 2: Final Planning ---
// Tính lại chi phí thật (mục 4.4), áp budget validation, trim theo value-for-money (mục 4.6).
export function buildFinalPlan(params: {
  preliminaryPlan: PreliminaryPlan;
  verifiedPricesByPlaceId: Record<string, number>;
  totalBudgetVnd: number;
  nights: number;
  people: number;
}): FinalPlan {
  const { preliminaryPlan, verifiedPricesByPlaceId, totalBudgetVnd, nights, people } = params;

  let items: PlannedItem[] = preliminaryPlan.items.map((item) => {
    const verified = verifiedPricesByPlaceId[item.place.id] ?? item.estimatedCostVnd;
    const isHotel = item.place.category === "HOTEL";
    const cost = isHotel ? verified * nights : verified * people;
    return { ...item, estimatedCostVnd: cost };
  });

  let totalCost = items.reduce((sum, i) => sum + i.estimatedCostVnd, 0);

  // Trim theo value-for-money (mục 4.6): giữ hotel, bữa ăn, item miễn phí (loại khỏi
  // danh sách xét), và tối thiểu 1 hoạt động/ngày.
  if (totalCost > totalBudgetVnd) {
    const removableCategories: PlaceCategory[] = ["ACTIVITY", "ATTRACTION"];
    const perDayCount: Record<number, number> = {};
    for (const item of items) {
      perDayCount[item.dayIndex] = (perDayCount[item.dayIndex] ?? 0) + 1;
    }

    const candidatesToTrim = items
      .filter(
        (item) =>
          removableCategories.includes(item.place.category) &&
          item.estimatedCostVnd > 0 && // bỏ qua item miễn phí
          perDayCount[item.dayIndex] > 1 // tối thiểu 1 hoạt động/ngày
      )
      .map((item) => ({
        item,
        valueForMoney: item.place.weightedScore / item.estimatedCostVnd,
      }))
      .sort((a, b) => a.valueForMoney - b.valueForMoney);

    for (const { item } of candidatesToTrim) {
      if (totalCost <= totalBudgetVnd) break;
      items = items.filter((i) => i !== item);
      perDayCount[item.dayIndex] -= 1;
      totalCost -= item.estimatedCostVnd;
    }
  }

  const isOverBudget = totalCost > totalBudgetVnd;

  return {
    items,
    budgetSummary: {
      totalBudgetVnd,
      estimatedTotalCostVnd: totalCost,
      isOverBudget,
      overBudgetByVnd: isOverBudget ? totalCost - totalBudgetVnd : 0,
    },
  };
}
