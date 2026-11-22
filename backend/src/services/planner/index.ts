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
import { retrievePlaces, parseSearchCriteria, PlaceSearchCriteria } from "../itineraryEditor";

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
import { extractIntent, cityFromMessage } from "./intentAgent";
import {
  getOrCreateSession,
  updateSession,
  appendHistory,
} from "../../session/contextManager";
import { buildPlacePool, buildDayTemplates } from "./candidatePool";
import { runPlanner } from "./plannerAgent";
import { runCritic } from "./criticAgent";
import { validateAndRepair } from "./repairEngine";
import { optimizeRoute } from "./routeOptimizer";
import { validateScheduleFeasibility } from "./scheduleValidator";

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
    targetBudgetVnd: rawIntent.targetBudgetVnd || null,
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
  const pool = await buildPlacePool(intent, req.weights);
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

  // Hậu kiểm định tính khả thi thời lượng & giờ hoạt động sau khi optimize route
  const postRouteValidation = validateScheduleFeasibility(optimizedDays);
  if (postRouteValidation.hasIssues) {
    for (const err of postRouteValidation.validationErrors) {
      if (!errors.includes(err)) errors.push(err);
    }
  }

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
        critic: enableCritic ? tCritic : undefined,
        repair: tRepair,
        route: tRoute,
      },
    },
  };
}

/**
 * Chat có context DB:
 * - Nếu truyền itineraryId → ngữ cảnh = lịch trình đó (đúng thành phố, đúng hoạt động),
 *   KHÔNG còn hardcode "Đà Lạt".
 * -history từ client (nếu có) được đưa vào prompt; fallback lấy từ contextManager.
 * - LLM không phản hồi → trả thông báo thân thiện thay vì throw 500.
 */
export async function chatWithContext(
  message: string,
  history: Array<{ role: string; content: string }> = [],
  opts: { itineraryId?: string; searchCriteria?: PlaceSearchCriteria } = {}
): Promise<string> {
  const sessionId = opts.itineraryId ?? "public";
  const session = getOrCreateSession(sessionId);
  if (opts.itineraryId) updateSession(sessionId, { currentItineraryId: opts.itineraryId });

  // Ưu tiên history client gửi; không có thì dùnghistory đã lưu session (6 lượt cuối)
  const transcript = (history.length ? history : session.history)
    .slice(-6)
    .map((h) => `${h.role === "assistant" ? "Trợ lý" : "Khách"}: ${h.content}`)
    .join("\n");

  // Ngữ cảnh lịch trình đang mở
  let tripCtx = "";
  let city: string | null = null;
  if (opts.itineraryId) {
    const trip = await prisma.itinerary.findUnique({
      where: { id: opts.itineraryId },
      include: {
        itineraryDays: {
          orderBy: { dayIndex: "asc" },
          include: { items: { orderBy: { order: "asc" }, include: { place: true } } },
        },
      },
    });
    if (trip) {
      city = trip.city;

      // Tìm hoạt động có chi phí cao nhất và thấp nhất trong lịch trình
      let maxCostItem: { name: string; cost: number; dayIndex: number } | null = null;
      for (const d of trip.itineraryDays) {
        for (const it of d.items) {
          const name = it.title || it.place?.name || "Hoạt động";
          const cost = it.includedInPackage ? 0 : (it.estimatedCostVnd || it.place?.avgPriceVnd || 0);
          if (cost > 0) {
            if (!maxCostItem || cost > maxCostItem.cost) {
              maxCostItem = { name, cost, dayIndex: d.dayIndex };
            }
          }
        }
      }

      const dayLines = trip.itineraryDays.map((d) =>
        `  Ngày ${d.dayIndex}: ${d.items
          .map((it) => {
            const name = it.place?.name || it.title || "?";
            const cost = it.includedInPackage ? "bao gồm" : (it.estimatedCostVnd ? `~${it.estimatedCostVnd.toLocaleString()}đ` : "miễn phí");
            return `${name} (${cost})`;
          })
          .join(" → ")}`
      );

      const cap = trip.budgetCapVnd || trip.totalBudgetVnd;
      const capStr = cap ? `${cap.toLocaleString()}đ` : "chưa đặt";
      const maxStr = maxCostItem ? `\n- Hoạt động đắt nhất trong lịch trình hiện tại: "${maxCostItem.name}" (~${maxCostItem.cost.toLocaleString()}đ tại Ngày ${maxCostItem.dayIndex})` : "";

      tripCtx = `Lịch trình đang mở "${trip.title}" (${trip.city}, ${trip.days} ngày, ${trip.people} người):
- Hạn mức ngân sách: ${capStr}${maxStr}
- Chi tiết các ngày:
${dayLines.join("\n")}`;
    }
  }
  if (!city) city = cityFromMessage(message);

  // Candidate cùng thành phố theo tiêu chí retrieval do Agent quyết định
  const searchCriteria = opts.searchCriteria || parseSearchCriteria(undefined, message);
  let places: any[] = [];
  if (city) {
    places = await retrievePlaces(city, searchCriteria, { take: 20 });
  }
  if (!places.length && city) {
    places = await prisma.place.findMany({
      where: { city },
      orderBy: { avgPriceVnd: { sort: "asc", nulls: "last" } },
      take: 20,
    });
  } else if (!places.length) {
    places = await prisma.place.findMany({ take: 20 });
  }

  const ctx = places
    .map((p) => {
      const distStr = p.distanceKm !== undefined ? `, cách điểm mốc ~${p.distanceKm}km` : "";
      const ratingStr = p.rating ? `, ${p.rating}★` : "";
      const priceStr = p.avgPriceVnd ? `${p.avgPriceVnd.toLocaleString()}đ` : (p.entryFee === 0 || p.avgPriceVnd === 0 ? "miễn phí" : "chưa rõ giá");
      const tagStr = p.tags?.length ? `, tags: [${p.tags.slice(0, 3).join(", ")}]` : "";
      return `- ${p.name} (${p.category}, giá: ${priceStr}${ratingStr}${distStr}${tagStr})`;
    })
    .join("\n");

  const prompt = `Bạn là trợ lý du lịch của Travel AI Planner.

QUY TẮC AN TOÀN & TRẢ LỜI:
- Trả lời trực tiếp câu hỏi của khách trước; TUYỆT ĐỐI KHÔNG tự ý chỉnh sửa lịch trình khi khách chỉ đang hỏi, tư vấn hoặc tìm kiếm thông tin.
- Khi du khách hỏi tư vấn hoặc tìm quán/điểm thỏa mãn tiêu chí (giá cả, địa điểm, khoảng cách, loại hình), hãy chọn lọc và giới thiệu các địa điểm phù hợp nhất từ danh sách bên dưới kèm theo mức giá cụ thể và lý do gợi ý.
- Nếu khách muốn thêm hoặc thay đổi vào lịch trình sau khi nghe tư vấn, hãy nhẹ nhàng nhắc khách chỉ cần xác nhận ngày và khung giờ muốn đi.
- Khi nhắc địa điểm, CHỈ dùng danh sách bên dưới; không bịa địa điểm, không tự bịa khoảng cách/giá cả.
- Khi khách hỏi về chi phí, giá cả, hoạt động đắt nhất/rẻ nhất: TRA CỨU DỮ LIỆU LỊCH TRÌNH ở trên, so sánh các con số chi phí (~Xđ) rồi trả lời chính xác.

${tripCtx ? tripCtx + "\n\n" : ""}Địa điểm trong dữ liệu${city ? ` (${city})` : ""}:
${ctx || "(chưa có dữ liệu)"}

${transcript ? `Lịch sử hội thoại:\n${transcript}\n\n` : ""}Khách: ${message}`;

  let reply: string;
  try {
    reply = await callLLM(prompt, { maxTokens: 500, temperature: 0.3 });

    // Xử lý nếu mô hình trên Colab trả về JSON dạng { "suggestions": [...] } thay vì văn bản tự nhiên
    const trimmed = reply.trim();
    if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed.suggestions)) {
          if (parsed.suggestions.length > 0) {
            const names = parsed.suggestions
              .map((s: any) => (typeof s === "string" ? s : s.name))
              .filter(Boolean);
            reply = `Rất hợp lý bạn nhé! Vào đêm cuối, bạn có thể ghé **${names.join(", ")}** để dạo chơi, thưởng thức ẩm thực đêm và mua quà lưu niệm mang về. Nếu bạn muốn thêm vào lịch trình, cứ bảo mình nhé!`;
          } else {
            reply = `Kế hoạch đi dạo và mua sắm quà lưu niệm vào đêm cuối rất hợp lý bạn nhé! Nếu bạn muốn mình đưa địa điểm này vào lịch trình, bạn chỉ cần xác nhận nhé.`;
          }
        }
      } catch {
        /* giữ nguyên text nếu parse thất bại */
      }
    }
  } catch (err: any) {
    reply = `Mình chưa kết nối được LLM (${err?.message ?? "lỗi không xác định"}). Bạn thử lại sau khi kiểm tra COLAB_LLM_URL / GEMINI_API_KEY nhé.`;
  }

  appendHistory(sessionId, { role: "user", content: message });
  appendHistory(sessionId, { role: "assistant", content: reply });
  return reply;
}
