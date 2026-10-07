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
}

export interface StructuredMeals {
  breakfast: string[];   // slot-specific: user muốn ăn X buổi sáng
  lunch: string[];       // slot-specific
  dinner: string[];      // slot-specific
  general: string[];     // chung, không chỉ định bữa (VD: "ăn vặt", "cafe")
}

export interface ExtractedIntent {
  city: string;
  days: number;
  people: number;
  budget: "low" | "medium" | "high";
  interests: string[];
  mealPreferences: StructuredMeals;
  vibe: string;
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
  | "evening_activity";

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
}

export interface LLMResponse {
  title: string;
  days: Array<{
    dayIndex: number;
    theme: string;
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
// Final Output
// ============================================================

export interface FinalActivity {
  time: string;
  slot: SlotType;
  placeId: string;
  note: string;
  filledBy: "llm" | "backend_fallback";
  place: {
    id: string;
    name: string;
    category: string;
    tags: string[];
    address: string | null;
    avgPriceVnd: number | null;
    latitude: number | null;
    longitude: number | null;
  };
}

export interface FinalDay {
  dayIndex: number;
  theme: string;
  activities: FinalActivity[];
  estimatedCost: number;
}

export interface PipelineStats {
  plannerTotal: number;
  plannerValid: number;
  plannerHallucinated: number;
  plannerDuplicate: number;
  plannerSemanticHard: number;
  criticCaught: number;
  backendFilled: number;
  skippedSlots: number;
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
    days: FinalDay[];
    totalCost: number;
    unmetRequirements: string[];
    validationErrors: string[];
    stats: PipelineStats;
  };
  criticIssues: CriticIssue[];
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
