/**
 * Planner Pipeline v10 — Shared Types
 * 
 * Tất cả interfaces/types dùng chung giữa các agent trong pipeline.
 */

import { Place } from "@prisma/client";

// ============================================================
// Request / Intent
// ============================================================

export interface TripRequest {
  message: string;
  city?: string;
  days?: number;
  people?: number;
  budget?: string;
  interests?: string[];
  enableCritic?: boolean; // true = 3-LLM (với Critic riêng), false/undefined = 2-LLM (Planner Self-Review)
  weights?: {
    cost: number;
    food: number;
    shopping: number;
    entertainment: number;
  };
}

export interface StructuredMeals {
  breakfast: string[];   // slot-specific: user muốn ăn X buổi sáng
  lunch: string[];       // slot-specific
  dinner: string[];      // slot-specific
  general: string[];     // chung, không chỉ định bữa (VD: "ăn vặt", "cafe")
}

export interface StructuredActivities {
  morning: string[];     // slot-specific: VD: "săn mây"
  afternoon: string[];   // slot-specific: VD: "vườn dâu"
  evening: string[];     // slot-specific: VD: "chợ đêm", "acoustic"
  general: string[];     // hoạt động chung
}

export interface SpatialConstraints {
  hotelNear?: string | null;      // VD: "chợ đêm", "hồ xuân hương"
  /** Location explicitly requested for accommodation; never inferred from trip city. */
  accommodationLocation?: string | null;
  /** Location explicitly requested for eating/drinking, only with a location preposition. */
  diningLocation?: string | null;
  diningNear?: string | null;
  activityNear?: string | null;
}

export interface ExtractedIntent {
  city: string;
  days: number;
  people: number;
  budget: "low" | "medium" | "high";
  targetBudgetVnd?: number | null; // Ngân sách bằng VND thực tế bóc tách được (VD: 5.000.000đ từ "5 củ", "5tr")
  interests: string[];
  mealPreferences: StructuredMeals;
  activityPreferences: StructuredActivities;
  mustVisitPlaces: string[];       // Địa điểm cụ thể được chỉ định: VD: ["chợ đêm", "Langbiang"]
  dietaryRestrictions: string[];   // Ràng buộc cấm/ăn kiêng: VD: ["không_ăn_chay", "không_ăn_hải_sản"]
  negativePreferences: string[];   // Những điều user không muốn: VD: ["chay", "hải sản"]
  spatialConstraints: SpatialConstraints;
  vibe: string;
  evidence?: {
    city?: string | null;
    days?: string | null;
    people?: string | null;
    budget?: string | null;
    interests?: string[];
    dietaryRestrictions?: string[];
    dietary?: string[];
    negativePreferences?: string[];
    negatives?: string[];
    mustVisitPlaces?: string[];
    mustVisit?: string[];
  };
  ambiguities?: Array<{
    field: string;
    issue: string;
    clarificationQuestion: string;
    suggestedOptions?: string[];
  }>;
  isDegraded?: boolean;
}

// ============================================================
// Candidate Pool
// ============================================================

export interface PlacePool {
  hotels: Place[];
  mainDining: Place[];
  cafeAndSnacks: Place[];
  attractions: Place[];
}

// ============================================================
// Day Template / Slots
// ============================================================

export type SlotType =
  | "breakfast"
  | "morning_activity"
  | "lunch"
  | "afternoon_activity"
  | "afternoon_snack"
  | "dinner"
  | "evening_activity"
  | "hotel_stay";

export interface SlotDef {
  slot: SlotType;
  time: string;
  source: "cafeAndSnacks" | "mainDining" | "attractions";
  required: boolean;
}

export interface DayTemplate {
  dayIndex: number;
  slots: SlotDef[];
}

// ============================================================
// LLM Planner Response
// ============================================================

export interface LLMSlotAssignment {
  slot: string;
  placeId: string;
  note: string;
  rationale?: string;
  experienceTip?: string;
}

export interface LLMResponse {
  title: string;
  overviewStory?: string;
  thoughtProcess?: {
    intentAnalysis?: string;
    selfReviewNotes?: string;
  };
  days: Array<{
    dayIndex: number;
    theme: string;
    pacingSummary?: string;
    assignments: LLMSlotAssignment[];
  }>;
  usedPlaceIds?: string[];
}

// ============================================================
// Critic
// ============================================================

export type CriticIssueType =
  | "slot_mismatch"
  | "meal_preference_mismatch"
  | "requirement_mismatch"
  | "requirement_drift"
  | "schedule_issue"
  | "closed_hours"
  | "insufficient_duration"
  | "schedule_too_packed"
  | "description_mismatch";

export interface CriticIssue {
  dayIndex: number;
  slot: string;
  placeId: string;
  type: CriticIssueType;
  severity: "high" | "medium" | "low";
  reason: string;
}

export interface CriticResponse {
  valid: boolean;
  issues: CriticIssue[];
}

// ============================================================
// Schedule Feasibility Issues
// ============================================================

export type ScheduleIssueCode =
  | "CLOSED_HOURS"
  | "INSUFFICIENT_DURATION"
  | "SCHEDULE_TOO_PACKED";

export interface ActivityScheduleIssue {
  code: ScheduleIssueCode;
  severity: "error" | "warning";
  message: string;
  expectedDuration?: number;
  allocatedDuration?: number;
  openingHours?: string;
  scheduledTime?: string;
}

// ============================================================
// Final Output
// ============================================================

export interface FinalActivity {
  time: string;
  slot: SlotType;
  placeId: string;
  note: string;
  rationale?: string;
  experienceTip?: string;
  filledBy: "llm" | "backend_fallback";
  /** Canonical cost for the entire party. */
  costVnd: number;
  /** A hotel marker is already accounted for by accommodation.hotelCost. */
  costIncludedInAccommodation?: boolean;
  scheduleIssue?: ActivityScheduleIssue;
  place: {
    id: string;
    name: string;
    category: string;
    tags: string[];
    address: string | null;
    avgPriceVnd: number | null;
    latitude: number | null;
    longitude: number | null;
    avgDuration?: number | null;
    openingHours?: any;
  };
}

export type VehicleMode = "car" | "bike" | "walking" | "bus";
export type LegStatus = "calculated" | "missing_coords" | "same_location";

export interface RouteSegment {
  from: string;
  to: string;
  fromCoords?: { lat: number | null; lng: number | null };
  toCoords?: { lat: number | null; lng: number | null };
  distanceKm: number;
  crowFliesKm?: number;
  estimatedMinutes: number;
  missingCoords?: boolean;
  status?: LegStatus;
  warning?: string;
  byVehicle?: {
    car: { distanceKm: number; estimatedMinutes: number };
    bike: { distanceKm: number; estimatedMinutes: number };
    walking?: { distanceKm: number; estimatedMinutes: number };
  };
}

export interface DayRouteInfo {
  totalDistanceKm: number;
  estimatedTravelMinutes: number;
  isEstimate?: boolean;
  calculationMethod?: "road_matrix_estimate" | "vietmap_routing";
  hasMissingCoords?: boolean;
  missingCoordsLegs?: number;
  totalLegs?: number;
  validLegs?: number;
  warning?: string;
  byVehicle?: {
    car: { totalDistanceKm: number; estimatedMinutes: number };
    bike: { totalDistanceKm: number; estimatedMinutes: number };
  };
  segments?: RouteSegment[];
}

export interface FinalDay {
  dayIndex: number;
  theme: string;
  pacingSummary?: string;
  activities: FinalActivity[];
  estimatedCost: number;
  route?: DayRouteInfo;
}

export interface PipelineStats {
  plannerTotal: number;
  plannerAttempted?: number;
  plannerValid: number;
  plannerHallucinated: number;
  plannerDuplicate: number;
  plannerSemanticHard: number;
  canonicalMismatchCount?: number;
  slotCategoryMismatchCount?: number;
  hardConstraintSatisfactionRate?: number;
  criticCaught: number;
  llmFilled?: number;
  backendFilled: number;
  skippedSlots: number;
}

export type ConstraintStatus = "satisfied" | "unavailable" | "conflict" | "unverified";

export interface ConstraintItem {
  id: string;
  name: string;
  status: ConstraintStatus;
  category: "destination" | "meal" | "activity" | "accommodation" | "spatial";
  detail: string;
}

export interface AccommodationInfo {
  required: boolean;
  status: ConstraintStatus;
  conflictReason?: string | null;
  near?: string | null;
  location?: string | null;
  hotel: Place | null;
  distanceToAnchorKm?: number | null;
  anchorName?: string | null;
  nights: number;
  estimatedCostVnd: number | null;
}

export interface PlannerResult {
  intent: ExtractedIntent;
  pool: {
    hotels: number;
    mainDining: number;
    cafeAndSnacks: number;
    attractions: number;
  };
  itinerary: {
    title: string;
    overviewStory?: string;
    hotel?: Place | null;
    accommodation?: AccommodationInfo | null;
    days: FinalDay[];
    activitiesCost: number;
    hotelCost: number;
    totalCost: number;
    budgetStatus: "confirmed" | "incomplete";
    constraintsSummary: ConstraintItem[];
    unmetRequirements: string[];
    validationErrors: string[];
    stats: PipelineStats;
  };
  criticIssues: CriticIssue[];
  metadata?: {
    mode: "2-llm" | "3-llm";
    durationMs: {
      total: number;
      intent: number;
      planner: number;
      critic?: number;
      repair: number;
      route: number;
    };
  };
}

// ============================================================
// Utilities
// ============================================================

export function textOf(p: Place): string {
  return (p.name + " " + p.tags.join(" ") + " " + (p.description || "")).toLowerCase();
}

export function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
