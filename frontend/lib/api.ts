const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api";

export interface CreateItineraryResponse {
  request: {
    city: string;
    days: number;
    people: number;
    totalBudgetVnd?: number;
    preferences: string[];
  };
  days: Array<{ dayIndex: number; items: unknown[]; estimatedCostVnd: number }>;
  budgetSummary: {
    totalBudgetVnd: number;
    estimatedTotalCostVnd: number;
    isOverBudget: boolean;
    overBudgetByVnd: number;
  };
  explanation: string;
}

export async function createItinerary(
  message: string,
): Promise<CreateItineraryResponse> {
  // Đổi từ "/itineraries" thành "/planner/generate"
  const res = await fetch(`${API_BASE_URL}/planner/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message }),
  });

  if (!res.ok) {
    throw new Error(`API lỗi: ${res.status}`);
  }

  return res.json();
}
