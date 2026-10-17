/**
 * Pipeline Orchestrator v10 — Multi-Agent Travel Planner
 *
 * Kiến trúc:
 *   LLM #1 (Intent) → DB Retrieval → LLM #2 (Planner) → LLM #3 (Critic) → Backend Repair
 *
 * File này chỉ điều phối flow, không chứa business logic.
 */

import { prisma } from "../../db/prismaClient";
import { callLLM } from "../llmService";

// Re-export types
export type {
  TripRequest,
  ExtractedIntent,
  StructuredMeals,
  CriticIssue,
  CriticResponse,
  PlannerResult,
  PipelineStats,
} from "./types";

import { TripRequest, ExtractedIntent, PlannerResult, CriticIssue, textOf } from "./types";
import { extractIntent } from "./intentAgent";
import { buildPlacePool, buildDayTemplates } from "./candidatePool";
import { runPlanner } from "./plannerAgent";
import { runCritic } from "./criticAgent";
import { validateAndRepair } from "./repairEngine";
import { optimizeRoute } from "./routeOptimizer";

/** Raised before any planning LLM call when the requested city has no records. */
export class CityDataUnavailableError extends Error {
  constructor(public readonly city: string) {
    super(`Chưa có dữ liệu địa điểm cho ${city}. Vui lòng chọn điểm đến khác hoặc nạp dữ liệu cho thành phố này.`);
    this.name = "CityDataUnavailableError";
  }
}

// ============================================================
// Main Pipeline
// ============================================================

export async function generateTripPlan(req: TripRequest): Promise<PlannerResult> {
  const tTotalStart = Date.now();
  const enableCritic = req.enableCritic ?? false;
  const mode = enableCritic ? "3-llm" : "2-llm";

  console.log(`\n🚀 [Pipeline] Starting Planner in mode: ${mode.toUpperCase()} (Critic: ${enableCritic ? "ENABLED" : "DISABLED"})...`);

  // Step 1: Intent
  const tIntentStart = Date.now();
  console.log("🧠 [LLM #1] Intent...");
  const rawIntent = await extractIntent(req.message);
  const intent: ExtractedIntent = {
    city: req.city || rawIntent.city,
    days: req.days || rawIntent.days,
    people: req.people || rawIntent.people,
    budget: (req.budget && ["low", "medium", "high"].includes(req.budget)
      ? req.budget
      : rawIntent.budget) as "low" | "medium" | "high",
    interests: req.interests || rawIntent.interests,
    mustVisitPlaces: rawIntent.mustVisitPlaces || [],
    dietaryRestrictions: rawIntent.dietaryRestrictions || [],
    negativePreferences: rawIntent.negativePreferences || [],
    mealPreferences: rawIntent.mealPreferences,
    activityPreferences: rawIntent.activityPreferences || { morning: [], afternoon: [], evening: [], general: [] },
    spatialConstraints: rawIntent.spatialConstraints || { hotelNear: null, diningNear: null, activityNear: null },
    vibe: rawIntent.vibe,
  };
  const tIntent = Date.now() - tIntentStart;
  console.log("   →", JSON.stringify(intent, null, 2), `(${tIntent}ms)`);

  // Step 2: Pool
  console.log("🗄️  [DB] Pool...");
  const pool = await buildPlacePool(intent);
  console.log(
    `   → H:${pool.hotels.length} M:${pool.mainDining.length} S:${pool.cafeAndSnacks.length} A:${pool.attractions.length}`
  );
  const poolSize = pool.hotels.length + pool.mainDining.length + pool.cafeAndSnacks.length + pool.attractions.length;
  if (poolSize === 0) {
    console.warn(`   → No place data for ${intent.city}; stopping before Planner.`);
    throw new CityDataUnavailableError(intent.city);
  }

  // Step 3: Planner
  const tPlannerStart = Date.now();
  console.log("✍️  [LLM #2] Planner (với Self-Review)...");
  const templates = buildDayTemplates(intent);
  const draftPlan = await runPlanner(intent, pool, templates);
  const tPlanner = Date.now() - tPlannerStart;

  if (draftPlan.thoughtProcess) {
    if (draftPlan.thoughtProcess.intentAnalysis) {
      console.log(`   🤔 [Intent Analysis]: ${draftPlan.thoughtProcess.intentAnalysis}`);
    }
    if (draftPlan.thoughtProcess.selfReviewNotes) {
      console.log(`   🔍 [Self-Review]: ${draftPlan.thoughtProcess.selfReviewNotes}`);
    }
  }
  console.log(`   → Planner hoàn thành (${tPlanner}ms)`);

  // Step 4: Critic (Optional Toggle)
  let issues: CriticIssue[] = [];
  let tCritic = 0;
  if (enableCritic) {
    const tCriticStart = Date.now();
    console.log("🧐 [LLM #3] Critic...");
    const criticResponse = await runCritic(req.message, intent, pool, draftPlan);
    tCritic = Date.now() - tCriticStart;
    issues = Array.isArray(criticResponse.issues) ? criticResponse.issues : [];
    if (issues.length > 0) {
      console.log(`   → ${issues.length} issue(s) found (${tCritic}ms)`);
    } else {
      console.log(`   → Clean draft! (${tCritic}ms)`);
    }
  } else {
    console.log("⏭️  [LLM #3] Critic: Bỏ qua (Chế độ 2-LLM với Planner Self-Review)");
  }

  // Step 5: Repair & Validate
  const tRepairStart = Date.now();
  console.log("🛡️  [Backend] Repair & Validate...");
  const {
    days,
    hotel,
    accommodation,
    activitiesCost,
    hotelCost,
    totalCost,
    budgetStatus,
    constraintsSummary,
    errors,
    stats,
    unmetRequirements,
  } = validateAndRepair(draftPlan, pool, templates, intent, issues);
  const tRepair = Date.now() - tRepairStart;

  // Detect intent-level unmet requirements
  const finalUnmet = [...unmetRequirements];
  const checkPrefs = (prefs: string[], mealName: string) => {
    for (const pref of prefs) {
      const prefLower = pref.toLowerCase();
      const hasInPool =
        pool.mainDining.some((p) => textOf(p).includes(prefLower)) ||
        pool.cafeAndSnacks.some((p) => textOf(p).includes(prefLower));
      if (!hasInPool) {
        finalUnmet.push(
          `Yêu cầu món "${pref}" (${mealName}): Không có trong database.`
        );
      }
    }
  };
  checkPrefs(intent.mealPreferences.breakfast, "Sáng");
  checkPrefs(intent.mealPreferences.lunch, "Trưa");
  checkPrefs(intent.mealPreferences.dinner, "Tối");
  checkPrefs(intent.mealPreferences.general, "Chung");

  const totalActivities = days.reduce((s, d) => s + d.activities.length, 0);

  // Step 6: Route Optimizer (distance-aware reordering)
  const tRouteStart = Date.now();
  console.log("🗺️  [Route] Optimizing travel distance...");
  const optimizedDays = optimizeRoute(days);
  const totalDistKm = optimizedDays.reduce((s, d) => s + d.route.totalDistanceKm, 0);
  const totalTravelMin = optimizedDays.reduce((s, d) => s + d.route.estimatedTravelMinutes, 0);
  const tRoute = Date.now() - tRouteStart;
  console.log(
    `   → ${Math.round(totalDistKm * 10) / 10} km total | ~${totalTravelMin} phút di chuyển (${tRoute}ms)`
  );

  const tTotal = Date.now() - tTotalStart;
  console.log(
    `✅ Done: [${mode.toUpperCase()}] ${totalActivities} activities in ${tTotal}ms | Total Cost: ${totalCost.toLocaleString()}đ (Activities: ${activitiesCost.toLocaleString()}đ + Hotel: ${hotelCost.toLocaleString()}đ) | Planner: ${stats.plannerValid}/${stats.plannerTotal} valid | Backend:${stats.backendFilled} Skip:${stats.skippedSlots} | Critic:${stats.criticCaught} Dup:${stats.plannerDuplicate} Halluc:${stats.plannerHallucinated}`
  );

  return {
    intent,
    pool: {
      hotels: pool.hotels.length,
      mainDining: pool.mainDining.length,
      cafeAndSnacks: pool.cafeAndSnacks.length,
      attractions: pool.attractions.length,
    },
    itinerary: {
      title: draftPlan.title || `Chuyến đi ${intent.city}`,
      hotel: hotel || null,
      accommodation: accommodation || null,
      days: optimizedDays,
      activitiesCost,
      hotelCost,
      totalCost,
      budgetStatus,
      constraintsSummary,
      unmetRequirements: finalUnmet,
      validationErrors: errors,
      stats,
    },
    criticIssues: issues,
    metadata: {
      mode,
      durationMs: {
        total: tTotal,
        intent: tIntent,
        planner: tPlanner,
        critic: enableCritic ? tCritic : undefined,
        repair: tRepair,
        route: tRoute,
      },
    },
  };
}

/**
 * Chat có context DB.
 */
export async function chatWithContext(
  message: string,
  history: Array<{ role: string; content: string }> = []
): Promise<string> {
  const places = await prisma.place.findMany({
    where: { city: "Đà Lạt" },
    take: 20,
  });
  const ctx = places
    .map((p) => `${p.name} (${p.category}, ${p.avgPriceVnd || 0}đ)`)
    .join("\n");
  return await callLLM(
    `Trợ lý du lịch. Gợi ý từ:\n${ctx}\n\nKhách: ${message}`
  );
}
