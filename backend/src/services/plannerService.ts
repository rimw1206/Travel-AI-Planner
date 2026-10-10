/**
 * Backward-compatible re-export from the new modular planner pipeline.
 *
 * Cấu trúc mới:
 *   services/planner/
 *   ├── types.ts          — Shared interfaces
 *   ├── intentAgent.ts    — Agent 1: Intent Extraction (LLM)
 *   ├── candidatePool.ts  — DB Retrieval + Pool builder
 *   ├── plannerAgent.ts   — Agent 2: Itinerary Planner (LLM)
 *   ├── criticAgent.ts    — Agent 3: Semantic Critic (LLM)
 *   ├── repairEngine.ts   — Backend Repair + Hard Validator
 *   └── index.ts          — Pipeline orchestrator
 */

export {
  generateTripPlan,
  chatWithContext,
  CityDataUnavailableError,
} from "./planner";

export type {
  TripRequest,
  ExtractedIntent,
  StructuredMeals,
  CriticIssue,
  CriticResponse,
  PlannerResult,
  PipelineStats,
} from "./planner";
