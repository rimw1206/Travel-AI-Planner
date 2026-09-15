/** Kết quả LLM #1 trích xuất từ yêu cầu tự nhiên của người dùng */
export interface TravelRequest {
  destination: string;
  days: number;
  budget?: number;
  numberOfPeople?: number;
  preferences: string[];
  transportation?: string;
  /** true nếu thông tin chưa đủ để sinh lịch trình, cần AI hỏi lại */
  needsClarification: boolean;
  clarificationQuestion?: string;
}

export interface ScoredPlace {
  id: string;
  name: string;
  category: "ATTRACTION" | "HOTEL" | "RESTAURANT" | "ACTIVITY";
  city: string;
  priceLevel: number | null;
  avgRating: number;
  latitude: number | null;
  longitude: number | null;
  tags: string[];
  /** điểm số do Recommendation Engine tính (weighted scoring) */
  score: number;
}

export interface PlannedItem {
  placeId: string;
  name: string;
  startTime: string;
  endTime: string;
  latitude: number | null;
  longitude: number | null;
}

export interface PlannedDay {
  dayIndex: number;
  items: PlannedItem[];
}

export interface GeneratedItinerary {
  destination: string;
  days: PlannedDay[];
}

/** Ý định chỉnh sửa lịch trình mà LLM #1 phân loại từ câu lệnh tự nhiên */
export type EditIntent =
  | { action: "ADD"; target: string; dayIndex?: number }
  | { action: "REMOVE"; target: string; dayIndex?: number }
  | { action: "REPLACE"; target: string; replacement: string; dayIndex?: number }
  | { action: "REOPTIMIZE_ROUTE"; dayIndex?: number }
  | { action: "ADJUST_BUDGET"; newBudget: number };
