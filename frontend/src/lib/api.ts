const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api";

export interface PlanResponse {
  type: "clarification" | "itinerary";
  question?: string;
  itinerary?: unknown;
  explanation?: string;
}

export async function planItinerary(sessionId: string, message: string): Promise<PlanResponse> {
  const res = await fetch(`${API_URL}/itinerary/plan`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sessionId, message }),
  });

  if (!res.ok) {
    throw new Error(`Lỗi gọi API: ${res.status}`);
  }

  return res.json();
}
