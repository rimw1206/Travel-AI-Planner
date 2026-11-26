/**
 * generateWithProgress — Pipeline orchestrator có SSE callback.
 *
 * Tách riêng để plannerController có thể gọi với `onProgress` callback
 * mà không làm thay đổi logic generateTripPlan gốc.
 */

import { prisma } from "../../db/prismaClient";

import { TripRequest, ExtractedIntent, PlannerResult, CriticIssue, textOf } from "./types";
import { extractIntent } from "./intentAgent";
import { buildPlacePool, buildDayTemplates } from "./candidatePool";
import { runPlanner } from "./plannerAgent";
import { runCritic } from "./criticAgent";
import { validateAndRepair } from "./repairEngine";
import { optimizeRoute } from "./routeOptimizer";
import { validateScheduleFeasibility } from "./scheduleValidator";
import { CityDataUnavailableError } from "./index";

export type ProgressStep =
  | { step: "intent";      message: string; doneMs?: number }
  | { step: "pool";        message: string; doneMs?: number; hotels: number; dining: number; attractions: number }
  | { step: "planning";    message: string; doneMs?: number }
  | { step: "critic";      message: string; doneMs?: number; issuesCount?: number }
  | { step: "repair";      message: string; doneMs?: number; filled: number; skipped: number }
  | { step: "route";       message: string; doneMs?: number; totalKm: number }
  | { step: "saving";      message: string }
  | { step: "done";        message: string; doneMs?: number };

export type ProgressCallback = (event: ProgressStep) => void;

export async function generateTripPlanWithProgress(
  req: TripRequest,
  onProgress?: ProgressCallback
): Promise<PlannerResult> {
  const notify = (ev: ProgressStep) => {
    if (onProgress) {
      try {
        onProgress(ev);
      } catch (err) {
        console.warn("[Pipeline] onProgress callback error:", err);
      }
    }
  };

  const tTotalStart = Date.now();
  const enableCritic = req.enableCritic ?? false;
  const mode = enableCritic ? "3-llm" : "2-llm";

  // ── Bước 1: Intent Extraction ────────────────────────────────
  notify({ step: "intent", message: "🧠 Phân tích yêu cầu của bạn..." });
  const tIntentStart = Date.now();
  const rawIntent = await extractIntent(req.message);
  const intent: ExtractedIntent = {
    city: req.city || rawIntent.city,
    days: req.days || rawIntent.days,
    people: req.people || rawIntent.people,
    budget: (req.budget && ["low", "medium", "high"].includes(req.budget)
      ? req.budget
      : rawIntent.budget) as "low" | "medium" | "high",
    targetBudgetVnd: rawIntent.targetBudgetVnd || null,
    interests: (req.interests && req.interests.length > 0) ? req.interests : rawIntent.interests,
    mustVisitPlaces: rawIntent.mustVisitPlaces || [],
    dietaryRestrictions: rawIntent.dietaryRestrictions || [],
    negativePreferences: rawIntent.negativePreferences || [],
    mealPreferences: rawIntent.mealPreferences,
    activityPreferences: rawIntent.activityPreferences || { morning: [], afternoon: [], evening: [], general: [] },
    spatialConstraints: rawIntent.spatialConstraints || { hotelNear: null, diningNear: null, activityNear: null },
    vibe: rawIntent.vibe,
    evidence: rawIntent.evidence,
    ambiguities: rawIntent.ambiguities,
    isDegraded: rawIntent.isDegraded,
  };
  const tIntent = Date.now() - tIntentStart;
  notify({
    step: "intent",
    message: `✅ Đã phân tích: ${intent.city}, ${intent.days} ngày, ${intent.people} người, ngân sách ${intent.budget}`,
    doneMs: tIntent,
  });

  // ── Bước 2: Candidate Pool ───────────────────────────────────
  notify({ step: "pool", message: "🗄️ Truy xuất địa điểm từ cơ sở dữ liệu...", hotels: 0, dining: 0, attractions: 0 });
  const tPoolStart = Date.now();
  const pool = await buildPlacePool(intent, req.weights);
  const poolSize = pool.hotels.length + pool.mainDining.length + pool.cafeAndSnacks.length + pool.attractions.length;
  if (poolSize === 0) {
    throw new CityDataUnavailableError(intent.city);
  }
  const tPool = Date.now() - tPoolStart;
  notify({
    step: "pool",
    message: `✅ Tìm thấy ${poolSize} địa điểm phù hợp (${pool.hotels.length} lưu trú · ${pool.mainDining.length + pool.cafeAndSnacks.length} ăn uống · ${pool.attractions.length} tham quan)`,
    hotels: pool.hotels.length,
    dining: pool.mainDining.length + pool.cafeAndSnacks.length,
    attractions: pool.attractions.length,
    doneMs: tPool,
  });

  // ── Bước 3: Planner Agent ────────────────────────────────────
  notify({ step: "planning", message: "✍️ AI đang lên lịch trình (Self-Review)..." });
  const tPlannerStart = Date.now();
  const templates = buildDayTemplates(intent);
  const draftPlan = await runPlanner(intent, pool, templates);
  const tPlanner = Date.now() - tPlannerStart;
  notify({
    step: "planning",
    message: `✅ Đã tạo lịch trình nháp (${Math.round(tPlanner / 1000)}s)`,
    doneMs: tPlanner,
  });

  // ── Bước 4: Critic (nếu bật) ─────────────────────────────────
  let issues: CriticIssue[] = [];
  let tCritic = 0;
  if (enableCritic) {
    notify({ step: "critic", message: "🧐 AI Critic đang rà soát chất lượng trải nghiệm..." });
    const tCriticStart = Date.now();
    const criticResponse = await runCritic(req.message, intent, pool, draftPlan);
    tCritic = Date.now() - tCriticStart;
    issues = Array.isArray(criticResponse.issues) ? criticResponse.issues : [];
    notify({
      step: "critic",
      message: issues.length > 0 ? `✅ Critic phát hiện ${issues.length} điểm cần cải thiện` : "✅ Bản nháp hoàn hảo, không có lỗi xung đột",
      doneMs: tCritic,
      issuesCount: issues.length,
    });
  }

  // ── Bước 5: Repair & Validate ────────────────────────────────
  notify({ step: "repair", message: "🛡️ Kiểm tra và sửa lỗi lịch trình...", filled: 0, skipped: 0 });
  const tRepairStart = Date.now();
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
  notify({
    step: "repair",
    message: `✅ Lịch trình hợp lệ (${stats.backendFilled} bổ sung · ${stats.skippedSlots} bỏ qua)`,
    doneMs: tRepair,
    filled: stats.backendFilled,
    skipped: stats.skippedSlots,
  });

  // ── Bước 6: Route Optimizer ──────────────────────────────────
  notify({ step: "route", message: "🗺️ Tối ưu lộ trình di chuyển...", totalKm: 0 });
  const tRouteStart = Date.now();
  const optimizedDays = optimizeRoute(days);
  const totalDistKm = optimizedDays.reduce((s, d) => s + d.route.totalDistanceKm, 0);
  const totalTravelMin = optimizedDays.reduce((s, d) => s + d.route.estimatedTravelMinutes, 0);
  const tRoute = Date.now() - tRouteStart;
  notify({
    step: "route",
    message: `✅ Tổng lộ trình: ${Math.round(totalDistKm * 10) / 10} km · ~${totalTravelMin} phút di chuyển`,
    doneMs: tRoute,
    totalKm: Math.round(totalDistKm * 10) / 10,
  });

  // Hậu kiểm định tính khả thi thời lượng & giờ hoạt động sau khi optimize route
  const postRouteValidation = validateScheduleFeasibility(optimizedDays);
  if (postRouteValidation.hasIssues) {
    for (const err of postRouteValidation.validationErrors) {
      if (!errors.includes(err)) errors.push(err);
    }
  }

  // Detect unmet prefs
  const finalUnmet = [...unmetRequirements];
  const checkPrefs = (prefs: string[], mealName: string) => {
    for (const pref of prefs) {
      const prefLower = pref.toLowerCase();
      const hasInPool =
        pool.mainDining.some((p) => textOf(p).includes(prefLower)) ||
        pool.cafeAndSnacks.some((p) => textOf(p).includes(prefLower));
      if (!hasInPool) {
        finalUnmet.push(`Yêu cầu món "${pref}" (${mealName}): Không có trong database.`);
      }
    }
  };
  checkPrefs(intent.mealPreferences.breakfast, "Sáng");
  checkPrefs(intent.mealPreferences.lunch, "Trưa");
  checkPrefs(intent.mealPreferences.dinner, "Tối");
  checkPrefs(intent.mealPreferences.general, "Chung");

  const tTotal = Date.now() - tTotalStart;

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
      overviewStory: draftPlan.overviewStory,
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
        critic: enableCritic ? tCritic : 0,
        repair: tRepair,
        route: tRoute,
      },
    },
  };
}
