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

import { TripRequest, ExtractedIntent, PlannerResult, textOf } from "./types";
import { extractIntent } from "./intentAgent";
import { buildPlacePool, buildDayTemplates } from "./candidatePool";
import { runPlanner } from "./plannerAgent";
import { runCritic } from "./criticAgent";
import { validateAndRepair } from "./repairEngine";
import { optimizeRoute } from "./routeOptimizer";

// ============================================================
// Main Pipeline
// ============================================================

export async function generateTripPlan(req: TripRequest): Promise<PlannerResult> {
  // Step 1: Intent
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
    mealPreferences: rawIntent.mealPreferences,
    vibe: rawIntent.vibe,
  };
  console.log("   →", JSON.stringify(intent, null, 2));

  // Step 2: Pool
  console.log("🗄️  [DB] Pool...");
  const pool = await buildPlacePool(intent);
  console.log(
    `   → H:${pool.hotels.length} M:${pool.mainDining.length} S:${pool.cafeAndSnacks.length} A:${pool.attractions.length}`
  );

  // Step 3: Planner
  console.log("✍️  [LLM #2] Planner...");
  const templates = buildDayTemplates(intent.days);
  const draftPlan = await runPlanner(intent, pool, templates);

  // Step 4: Critic
  console.log("🧐 [LLM #3] Critic...");
  const criticResponse = await runCritic(req.message, intent, pool, draftPlan);
  const issues = Array.isArray(criticResponse.issues) ? criticResponse.issues : [];
  if (issues.length > 0) {
    console.log(`   → ${issues.length} issue(s) found`);
  } else {
    console.log("   → Clean draft!");
  }

  // Step 5: Repair & Validate
  console.log("🛡️  [Backend] Repair & Validate...");
  const { days, errors, stats, unmetRequirements } = validateAndRepair(
    draftPlan,
    pool,
    templates,
    intent,
    issues
  );

  // Detect intent-level unmet requirements
  const finalUnmet = [...unmetRequirements];
  const checkPrefs = (prefs: string[], mealName: string) => {
    for (const pref of prefs) {
      const prefLower = pref.toLowerCase();
      const hasInPool = pool.mainDining.some((p) => textOf(p).includes(prefLower));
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
  console.log("🗺️  [Route] Optimizing travel distance...");
  const optimizedDays = optimizeRoute(days);
  const totalDistKm = optimizedDays.reduce((s, d) => s + d.route.totalDistanceKm, 0);
  const totalTravelMin = optimizedDays.reduce((s, d) => s + d.route.estimatedTravelMinutes, 0);
  console.log(
    `   → ${Math.round(totalDistKm * 10) / 10} km total | ~${totalTravelMin} phút di chuyển`
  );

  console.log(
    `✅ Done: ${totalActivities} activities | Planner: ${stats.plannerValid}/${stats.plannerTotal} valid | Backend:${stats.backendFilled} Skip:${stats.skippedSlots} | Critic:${stats.criticCaught} Dup:${stats.plannerDuplicate} Halluc:${stats.plannerHallucinated}`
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
      days: optimizedDays,
      totalCost: optimizedDays.reduce((s, d) => s + d.estimatedCost, 0),
      unmetRequirements: finalUnmet,
      validationErrors: errors,
      stats,
    },
    criticIssues: issues,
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
