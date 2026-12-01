import { Request, Response, NextFunction } from "express";
import { prisma } from "../db/prismaClient";
import { RecommendationEngine } from "../services/recommendationEngine";
import { generateTripPlan, chatWithContext, PlannerResult, CityDataUnavailableError } from "../services/plannerService";
import { generateTripPlanWithProgress } from "../services/planner/generateWithProgress";
import { checkLLMStatus } from "../services/llmService";
import {
  extractTripInfo,
  ColabUnavailableError,
  ExtractParseError,
} from "../services/colabExtractor";
import {
  classifyEditIntent,
  applyItineraryEdit,
  previewItineraryEdit,
  tripInclude,
  formatItinerarySnapshot,
} from "../services/itineraryEditor";
import { AuthUser, signGuestTripToken, verifyGuestTripToken } from "../middleware/auth";
import { cityFromMessage, detectAnyCityCandidate, extractBasicIntentWithLLM } from "../services/planner/intentAgent";
import { resolveInputIntent, generateConsultativeAdvice } from "../services/planner/intentResolver";
import { getSystemSettings } from "../services/settingsService";

/** Regex chốt chặn số ngày — hỗ trợ cả "2 ngày", "3 ngày 2 đêm", "2n1đ", "3n2d", "2n". */
export const DAY_COUNT_RE = /(?:(\d+)\s*(?:ngày|ngay|đêm|dem|n\b)|(\d+)\s*n\s*\d+\s*[đd])/i;

export function parseDaysFromMessage(message: string): number | null {
  const match = message.match(DAY_COUNT_RE);
  if (!match) return null;
  const daysStr = match[1] || match[2];
  const d = parseInt(daysStr, 10);
  return isNaN(d) || d <= 0 ? null : d;
}

/** Danh sách các thành phố hệ thống đã có dữ liệu mẫu sẵn sàng */
export const SUPPORTED_CITIES = [
  "Đà Lạt",
  "Đà Nẵng",
  "Hà Nội",
  "TP. Hồ Chí Minh",
  "Phú Quốc",
  "Sa Pa",
  "Ninh Bình",
  "Quy Nhơn",
  "Vũng Tàu",
  "Hạ Long",
  "Cần Thơ",
  "Nha Trang",
  "Hội An",
  "Huế",
];

/**
 * Lấy user để gắn Itinerary:
 * - Có token hợp lệ (optionalAuth) → gắn cho user đó.
 * - Không đăng nhập → guest (findFirst email guest, tạo nếu thiếu).
 */
async function resolveOwner(req: Request) {
  const authed = req.user as AuthUser | undefined;
  if (authed) return authed.id;
  let guest = await prisma.user.findFirst({ where: { email: "guest@travel.ai" } });
  if (!guest) {
    guest = await prisma.user.upsert({
      where: { email: "guest@travel.ai" },
      update: {},
      create: { email: "guest@travel.ai", name: "Guest" },
    });
  }
  return guest.id;
}

// ============================================================
// POST /api/planner/generate — Pipeline chính (Closed-World RAG)
// ============================================================
export const generate = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { message, city, days, people, budget, interests, enableCritic } = req.body;

    if (!message) {
      return res.status(400).json({
        error: 'Thiếu trường "message".',
        example: { message: "Tôi muốn đi Đà Lạt 2 ngày 1 đêm, thích ăn vặt và check-in" },
      });
    }

    // 1. Kiểm tra số ngày & điểm đến rõ ràng
    const explicitDays =
      typeof days === "number" && Number.isFinite(days) && days > 0
        ? days
        : typeof days === "string" && /^\d+$/.test(days) && parseInt(days, 10) > 0
          ? parseInt(days, 10)
          : 0;
    const explicitCity = typeof city === "string" && city.trim().length > 0 ? city.trim() : null;
    const explicitPeople = typeof people === "number" && people > 0 ? people : null;

    // Chốt chặn Phân giải ý định (Pre-Planner Intent Resolution Layer):
    // Phát hiện người dùng nhập nhiều điểm đến, nhiều khoảng thời gian mâu thuẫn
    const resolution = resolveInputIntent(message, {
      city: explicitCity,
      days: explicitDays > 0 ? explicitDays : null,
      people: explicitPeople,
    });

    if (resolution.status === "AMBIGUOUS") {
      const customAdvice = await generateConsultativeAdvice(message, resolution.detected_entities!);
      return res.status(422).json({
        code: resolution.code,
        error: resolution.error,
        ask_user: customAdvice || resolution.ask_user,
        missing_fields: resolution.missing_fields,
        suggestions: resolution.suggestions,
        detected_entities: resolution.detected_entities,
      });
    }

    // ── Ưu tiên trích xuất bằng LLM (LLM First) ──────────────────
    // LLM tự đọc hiểu câu tự nhiên để lấy thành phố, số ngày, ngân sách, sở thích.
    // Chỉ fallback sang regex/thủ công khi LLM chưa kết nối hoặc gặp lỗi mạng.
    const llmIntent = await extractBasicIntentWithLLM(message);

    const detectedCity =
      explicitCity ||
      llmIntent?.city ||
      cityFromMessage(message);

    const candidateCity =
      detectedCity ||
      detectAnyCityCandidate(message);

    const extractedDays =
      explicitDays > 0
        ? explicitDays
        : (llmIntent?.days && llmIntent.days > 0
            ? llmIntent.days
            : parseDaysFromMessage(message));

    const hasDaysInMessage = Boolean(extractedDays && extractedDays > 0);

    // 3. Chốt chặn Clarification: hỏi lại ngay nếu thiếu thông tin cốt lõi
    const missing_fields: Array<"city" | "days"> = [];
    if (!candidateCity) missing_fields.push("city");
    if (!hasDaysInMessage) missing_fields.push("days");

    if (missing_fields.length > 0) {
      const code =
        missing_fields.length === 2
          ? "MISSING_DESTINATION_AND_DAYS"
          : missing_fields.includes("city")
            ? "MISSING_CITY"
            : "MISSING_DAYS";

      const ask_user =
        missing_fields.length === 2
          ? "Bạn dự định đi du lịch ở thành phố nào và trong mấy ngày vậy ạ?"
          : missing_fields.includes("city")
            ? "Bạn dự định đi du lịch ở thành phố nào vậy ạ?"
            : "Bạn dự định đi trong mấy ngày vậy ạ?";

      return res.status(422).json({
        code,
        error: "Yêu cầu chưa đủ thông tin cơ bản để lập lịch trình.",
        ask_user,
        missing_fields,
        suggestions: {
          cities: SUPPORTED_CITIES,
          days: ["1 ngày", "2 ngày 1 đêm", "3 ngày 2 đêm", "4 ngày 3 đêm"],
        },
      });
    }

    // 3b. Kiểm tra thành phố có trong CSDL không (UNSUPPORTED_CITY)
    const targetCity = detectedCity || candidateCity!;
    const placeCount = await prisma.place.count({
      where: {
        city: {
          equals: targetCity,
          mode: "insensitive",
        },
      },
    });

    if (placeCount === 0) {
      return res.status(422).json({
        code: "UNSUPPORTED_CITY",
        error: `Chưa có dữ liệu địa điểm cho "${targetCity}".`,
        ask_user: `Hệ thống đã nhận diện điểm đến là "${targetCity}", tuy nhiên hiện tại cơ sở dữ liệu chưa có đủ dữ liệu địa điểm du lịch cho khu vực này. Bạn có muốn đổi sang các điểm đến sẵn sàng dưới đây không?`,
        unsupported_city: targetCity,
        missing_fields: ["city"],
        suggestions: {
          cities: SUPPORTED_CITIES,
          days: ["1 ngày", "2 ngày 1 đêm", "3 ngày 2 đêm", "4 ngày 3 đêm"],
        },
      });
    }

    // 4. Kiểm tra giới hạn số ngày tối đa (theo cấu hình hệ thống)
    const settings = await getSystemSettings();
    const finalDays = extractedDays || 1;

    if (finalDays > settings.maxDays) {
      return res.status(422).json({
        code: "EXCEEDED_MAX_DAYS",
        error: `Số ngày chuyến đi (${finalDays} ngày) vượt quá giới hạn tối đa (${settings.maxDays} ngày).`,
        ask_user: `Hệ thống hỗ trợ lập lịch trình chi tiết tối đa ${settings.maxDays} ngày. Bạn vui lòng chọn số ngày từ 1 đến ${settings.maxDays} ngày nhé!`,
        missing_fields: ["days"],
        suggestions: {
          days: [`${settings.maxDays} ngày`, "7 ngày", "5 ngày", "3 ngày 2 đêm"],
        },
      });
    }

    // Trọng số ưu tiên & sở thích cá nhân: User Preferences (nếu có) -> System Baseline
    let userWeights: any = null;
    let userPace: string | null = null;
    let userDefaultInterests: string[] = [];
    if (req.user?.id) {
      const dbUser = await prisma.user.findUnique({
        where: { id: req.user.id },
        select: { preferences: true },
      });
      if (dbUser?.preferences && typeof dbUser.preferences === "object") {
        const pref = dbUser.preferences as any;
        userWeights = pref.weights;
        if (pref.pace) userPace = pref.pace;
        if (Array.isArray(pref.defaultInterests) && pref.defaultInterests.length > 0) {
          userDefaultInterests = pref.defaultInterests;
        }
      }
    }
    const effectiveWeights = userWeights || settings.weights;
    const combinedInterests = Array.from(new Set([...(interests || []), ...userDefaultInterests]));
    const effectiveMessage = userPace && !message.toLowerCase().includes("nhịp") && !message.toLowerCase().includes("thư thả") && !message.toLowerCase().includes("chill")
      ? `${message} (Ưu tiên nhịp điệu ${userPace === "relaxed" ? "thư thả, nhẹ nhàng" : userPace === "fast" ? "sôi động, trải nghiệm nhiều" : "cân bằng vừa phải"})`
      : message;

    const result: PlannerResult = await generateTripPlan({
      message: effectiveMessage,
      city: targetCity,
      days: finalDays,
      people,
      budget,
      interests: combinedInterests.length > 0 ? combinedInterests : undefined,
      enableCritic,
      weights: effectiveWeights,
    });

    // Lưu vào DB — gắn với user đang đăng nhập (nếu có), không bao giờ "mượn" user khác
    const ownerId = await resolveOwner(req);

    const itinerary = await prisma.itinerary.create({
      data: {
        title: result.itinerary.title,
        city: result.intent.city,
        days: result.intent.days,
        people: result.intent.people,
        // Hạn mức và chi phí thực tế là hai số độc lập; không dùng tổng chi phí làm hạn mức.
        totalBudgetVnd: result.intent.targetBudgetVnd || result.itinerary.totalCost || null,
        budgetCapVnd: result.intent.targetBudgetVnd || null,
        userId: ownerId,
        itineraryDays: {
          create: result.itinerary.days.map((day) => ({
            dayIndex: day.dayIndex,
            estimatedCostVnd: Math.round(day.estimatedCost) || null,
            items: {
              create: day.activities.map((act, idx) => ({
                placeId: act.placeId,
                order: idx,
                startTime: act.time,
                estimatedCostVnd: act.costVnd ?? act.place?.avgPriceVnd ?? ((act.place as any)?.entryFee ?? null),
                title: act.place?.name || act.note || "Hoạt động",
                description: act.note || act.place?.address || null,
                category: act.place?.category || "ACTIVITY",
                includedInPackage: Boolean(act.costIncludedInAccommodation),
              })),
            },
          })),
        },
      },
    });

    const isGuest = !req.user;
    const guestToken = isGuest ? signGuestTripToken(itinerary.id) : undefined;

    // Response bao gồm cả validation errors, unmet requirements và metadata pipeline
    res.status(201).json({
      data: {
        itineraryId: itinerary.id,
        guestToken,
        intent: result.intent,
        pool: result.pool,
        itinerary: result.itinerary,
      },
      meta: {
        validationErrors: result.itinerary.validationErrors,
        unmetRequirements: result.itinerary.unmetRequirements,
        hallucinationsDetected: result.itinerary.validationErrors.length,
        metadata: result.metadata,
      },
    });
  } catch (error) {
    if (error instanceof CityDataUnavailableError) {
      return res.status(422).json({
        code: "UNSUPPORTED_CITY",
        error: error.message,
        ask_user: `Hiện tại cơ sở dữ liệu chưa có đủ dữ liệu địa điểm cho "${error.city}". Bạn vui lòng chọn một trong các điểm đến đã sẵn sàng dưới đây nhé!`,
        unsupported_city: error.city,
        missing_fields: ["city"],
        suggestions: {
          cities: SUPPORTED_CITIES,
          days: ["1 ngày", "2 ngày 1 đêm", "3 ngày 2 đêm", "4 ngày 3 đêm"],
        },
      });
    }
    next(error);
  }
};


// ============================================================
// POST /api/planner/stream — SSE: stream từng bước pipeline
// ============================================================
export const generateStream = async (req: Request, res: Response) => {
  const { message, city, days, people, budget, interests, enableCritic } = req.body;

  // Thiết lập headers SSE
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders();

  /** Gửi 1 SSE event */
  const send = (event: string, data: object) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    // Flush ngay (Express không buffer, nhưng một số proxy cần)
    if ((res as any).flush) (res as any).flush();
  };

  try {
    if (!message) {
      send("error", { message: 'Thiếu trường "message".' });
      return res.end();
    }

    // Validate cơ bản (giống generate)
    const { cityFromMessage, detectAnyCityCandidate } = await import("../services/planner/intentAgent");
    const { resolveInputIntent, generateConsultativeAdvice } = await import("../services/planner/intentResolver");
    const { getSystemSettings } = await import("../services/settingsService");

    const explicitCity = typeof city === "string" && city.trim().length > 0 ? city.trim() : null;
    const explicitDays =
      typeof days === "number" && Number.isFinite(days) && days > 0
        ? days
        : typeof days === "string" && /^\d+$/.test(days) && parseInt(days, 10) > 0
          ? parseInt(days, 10)
          : 0;
    const explicitPeople = typeof people === "number" && people > 0 ? people : null;

    // Chốt chặn Phân giải ý định (Pre-Planner Intent Resolution Layer)
    const resolution = resolveInputIntent(message, {
      city: explicitCity,
      days: explicitDays > 0 ? explicitDays : null,
      people: explicitPeople,
    });

    if (resolution.status === "AMBIGUOUS") {
      const customAdvice = await generateConsultativeAdvice(message, resolution.detected_entities!);
      send("clarification", {
        code: resolution.code,
        error: resolution.error,
        ask_user: customAdvice || resolution.ask_user,
        missing_fields: resolution.missing_fields,
        suggestions: resolution.suggestions,
        detected_entities: resolution.detected_entities,
      });
      return res.end();
    }

    // ── Ưu tiên trích xuất bằng LLM (LLM First) ──────────────────
    // LLM đọc hiểu tự nhiên để lấy thành phố, số ngày, ngân sách, sở thích.
    // Chỉ fallback sang regex/thủ công khi LLM chưa kết nối hoặc gặp lỗi mạng.
    const llmIntent = await extractBasicIntentWithLLM(message);

    const detectedCity =
      explicitCity ||
      llmIntent?.city ||
      cityFromMessage(message);

    const candidateCity =
      detectedCity ||
      detectAnyCityCandidate(message);

    const extractedDays =
      explicitDays > 0
        ? explicitDays
        : (llmIntent?.days && llmIntent.days > 0
            ? llmIntent.days
            : parseDaysFromMessage(message));

    const hasDaysInMessage = Boolean(extractedDays && extractedDays > 0);

    const missing_fields: Array<"city" | "days"> = [];
    if (!candidateCity) missing_fields.push("city");
    if (!hasDaysInMessage) missing_fields.push("days");

    if (missing_fields.length > 0) {
      send("clarification", {
        code: missing_fields.length === 2 ? "MISSING_DESTINATION_AND_DAYS" : missing_fields.includes("city") ? "MISSING_CITY" : "MISSING_DAYS",
        ask_user: missing_fields.length === 2
          ? "Bạn dự định đi du lịch ở thành phố nào và trong mấy ngày vậy ạ?"
          : missing_fields.includes("city")
            ? "Bạn dự định đi du lịch ở thành phố nào vậy ạ?"
            : "Bạn dự định đi trong mấy ngày vậy ạ?",
        missing_fields,
        suggestions: { cities: SUPPORTED_CITIES, days: ["1 ngày", "2 ngày 1 đêm", "3 ngày 2 đêm", "4 ngày 3 đêm"] },
      });
      return res.end();
    }

    const targetCity = detectedCity || candidateCity!;

    // Kiểm tra thành phố có dữ liệu
    const placeCount = await prisma.place.count({
      where: { city: { equals: targetCity, mode: "insensitive" } },
    });
    if (placeCount === 0) {
      send("clarification", {
        code: "UNSUPPORTED_CITY",
        ask_user: `Hệ thống chưa có dữ liệu địa điểm cho "${targetCity}". Bạn có muốn đổi sang điểm đến khác không?`,
        unsupported_city: targetCity,
        missing_fields: ["city"],
        suggestions: { cities: SUPPORTED_CITIES, days: ["1 ngày", "2 ngày 1 đêm", "3 ngày 2 đêm", "4 ngày 3 đêm"] },
      });
      return res.end();
    }

    const settings = await getSystemSettings();
    const finalDays = extractedDays || 1;
    if (finalDays > settings.maxDays) {
      send("clarification", {
        code: "EXCEEDED_MAX_DAYS",
        ask_user: `Hệ thống hỗ trợ tối đa ${settings.maxDays} ngày. Bạn vui lòng chọn số ngày nhỏ hơn nhé!`,
        missing_fields: ["days"],
        suggestions: { days: [`${settings.maxDays} ngày`, "7 ngày", "5 ngày", "3 ngày 2 đêm"] },
      });
      return res.end();
    }

    // Trọng số ưu tiên & sở thích cá nhân: User Preferences (nếu có) -> System Baseline
    let userWeightsStream: any = null;
    let userPaceStream: string | null = null;
    let userDefaultInterestsStream: string[] = [];
    if (req.user?.id) {
      const dbUser = await prisma.user.findUnique({
        where: { id: req.user.id },
        select: { preferences: true },
      });
      if (dbUser?.preferences && typeof dbUser.preferences === "object") {
        const pref = dbUser.preferences as any;
        userWeightsStream = pref.weights;
        if (pref.pace) userPaceStream = pref.pace;
        if (Array.isArray(pref.defaultInterests) && pref.defaultInterests.length > 0) {
          userDefaultInterestsStream = pref.defaultInterests;
        }
      }
    }
    const effectiveWeightsStream = userWeightsStream || settings.weights;
    const combinedInterestsStream = Array.from(new Set([...(interests || []), ...userDefaultInterestsStream]));
    const effectiveMessageStream = userPaceStream && !message.toLowerCase().includes("nhịp") && !message.toLowerCase().includes("thư thả") && !message.toLowerCase().includes("chill")
      ? `${message} (Ưu tiên nhịp điệu ${userPaceStream === "relaxed" ? "thư thả, nhẹ nhàng" : userPaceStream === "fast" ? "sôi động, trải nghiệm nhiều" : "cân bằng vừa phải"})`
      : message;

    // Chạy pipeline với progress callback
    const result = await generateTripPlanWithProgress(
      {
        message: effectiveMessageStream,
        city: targetCity,
        days: finalDays,
        people,
        budget,
        interests: combinedInterestsStream.length > 0 ? combinedInterestsStream : undefined,
        enableCritic,
        weights: effectiveWeightsStream,
      },
      (progress) => send("progress", progress)
    );

    // Lưu vào DB
    send("progress", { step: "saving", message: "💾 Đang lưu lịch trình..." });
    const ownerId = await resolveOwner(req);
    const itinerary = await prisma.itinerary.create({
      data: {
        title: result.itinerary.title,
        city: result.intent.city,
        days: result.intent.days,
        people: result.intent.people,
        // Luồng streaming trước đây lưu nhầm tổng thực tế thành hạn mức, khiến lịch trình
        // vượt 5tr vẫn hiển thị 5tr sau khi khôi phục.
        totalBudgetVnd: result.intent.targetBudgetVnd || result.itinerary.totalCost || null,
        budgetCapVnd: result.intent.targetBudgetVnd || null,
        userId: ownerId,
        itineraryDays: {
          create: result.itinerary.days.map((day) => ({
            dayIndex: day.dayIndex,
            estimatedCostVnd: Math.round(day.estimatedCost) || null,
            items: {
              create: day.activities.map((act: any, idx: number) => ({
                placeId: act.placeId,
                order: idx,
                startTime: act.time,
                estimatedCostVnd: act.costVnd ?? act.place?.avgPriceVnd ?? ((act.place as any)?.entryFee ?? null),
                title: act.place?.name || act.note || "Hoạt động",
                description: act.note || act.place?.address || null,
                category: act.place?.category || "ACTIVITY",
                includedInPackage: Boolean(act.costIncludedInAccommodation),
              })),
            },
          })),
        },
      },
    });

    const isGuest = !req.user;
    const guestToken = isGuest ? signGuestTripToken(itinerary.id) : undefined;

    // Gửi kết quả cuối
    send("done", {
      itineraryId: itinerary.id,
      guestToken,
      intent: result.intent,
      pool: result.pool,
      itinerary: result.itinerary,
      meta: {
        validationErrors: result.itinerary.validationErrors,
        unmetRequirements: result.itinerary.unmetRequirements,
        metadata: result.metadata,
      },
    });

    res.end();
  } catch (err: any) {
    if (err instanceof CityDataUnavailableError) {
      send("clarification", {
        code: "UNSUPPORTED_CITY",
        ask_user: err.message,
        unsupported_city: err.city,
        missing_fields: ["city"],
        suggestions: { cities: SUPPORTED_CITIES },
      });
    } else {
      send("error", { message: err?.message || "Đã xảy ra lỗi máy chủ." });
    }
    res.end();
  }
};

// ============================================================
// POST /api/planner/extract — Bóc tách qua model Colab (hỏi lại khi thiếu info)
// ============================================================
export const extract = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { message } = req.body;
    if (!message || typeof message !== "string") {
      return res.status(400).json({ error: 'Thiếu trường "message".' });
    }
    try {
      const payload = await extractTripInfo(message);
      // Model trả chưa đủ → 200 với is_complete:false để UI hiện ask_user
      return res.json({ data: payload });
    } catch (err) {
      if (err instanceof ColabUnavailableError) {
        return res.status(503).json({ code: "COLAB_UNAVAILABLE", error: err.message });
      }
      if (err instanceof ExtractParseError) {
        return res.status(502).json({ code: "EXTRACT_BAD_JSON", error: err.message });
      }
      throw err;
    }
  } catch (error) {
    next(error);
  }
};

// ============================================================
// GET /api/planner/status — Health check & Pipeline configuration
// ============================================================
export const getStatus = async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const llmStatus = await checkLLMStatus();
    const placesCount = await prisma.place.count();

    res.json({
      status: "ok",
      llm: llmStatus,
      database: {
        connected: true,
        totalPlaces: placesCount,
      },
      pipeline: {
        architecture: "2-LLM (Intent + Planner with Self-Review) default, Critic optional",
        stages: 6,
      },
    });
  } catch (error) {
    next(error);
  }
};

// ============================================================
// POST /api/planner/chat — Chat + phân loại, hỏi xác nhận & thực thi EditIntent
// ============================================================
export const chat = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { message, history = [], itineraryId, confirmed, pendingAction } = req.body;
    if (!message && confirmed === undefined) {
      return res.status(400).json({ error: 'Thiếu trường "message".' });
    }

    // Nếu đang mở 1 lịch trình → xử lý xác nhận hoặc phân loại ý định chỉnh sửa
    if (itineraryId && typeof itineraryId === "string") {
      const trip = await prisma.itinerary.findUnique({
        where: { id: itineraryId },
        include: {
          ...tripInclude,
          user: { select: { email: true } },
        },
      });
      if (!trip) {
        return res.status(404).json({ error: "Không tìm thấy lịch trình." });
      }
      // Kiểm tra quyền chỉnh sửa: User sở hữu hoặc Khách vãng lai có guestToken hợp lệ
      const user = req.user as AuthUser | undefined;
      const isGuestOwner = trip.user?.email === "guest@travel.ai" && verifyGuestTripToken(req, trip.id);

      if (!user) {
        if (!isGuestOwner) {
          return res.status(401).json({
            error: "Vui lòng đăng nhập hoặc cung cấp guest token hợp lệ để chỉnh sửa lịch trình này",
          });
        }
      } else {
        if (trip.user?.email === "guest@travel.ai") {
          // Chỉ cho phép claim lịch trình sang user nếu người đó có guestToken của trip (tránh cướp trip của khách khác)
          if (!isGuestOwner && trip.isPublic === false && user.role !== "ADMIN") {
            return res.status(403).json({ error: "Không có quyền chỉnh sửa lịch trình của khách khác" });
          }
          await prisma.itinerary.update({
            where: { id: trip.id },
            data: { userId: user.id },
          });
        } else if (user.role !== "ADMIN" && trip.userId !== user.id) {
          return res.status(403).json({ error: "Không có quyền chỉnh sửa lịch trình này" });
        }
      }

      // Xác nhận là tín hiệu UI có cấu trúc, không suy diễn từ các từ như "y"/"ok".
      const isAgreement = confirmed === true;
      const isPureRejection = confirmed === false;

      // A. Nếu có pendingAction đang chờ xác nhận:
      if (pendingAction && typeof pendingAction === "object" && pendingAction.action) {
        if (isAgreement) {
          const applied = await applyItineraryEdit(itineraryId, pendingAction, message || "Xác nhận", history);
          const updated = await prisma.itinerary.findUnique({
            where: { id: itineraryId },
            include: {
              itineraryDays: {
                orderBy: { dayIndex: "asc" },
                include: {
                  items: {
                    orderBy: { order: "asc" },
                    include: { place: true },
                  },
                },
              },
            },
          });
          return res.json({
            data: {
              response: applied.ok
                ? `✅ ${applied.message}`
                : `Chưa áp dụng được: ${applied.message}`,
              intent: applied.applied ?? pendingAction,
              applied: applied.ok,
              requiresConfirmation: false,
              pendingAction: null,
              itinerary: updated,
              timestamp: new Date().toISOString(),
            },
          });
        }

        if (isPureRejection) {
          return res.json({
            data: {
              response: "Đã hủy thao tác. Lịch trình của bạn được giữ nguyên.",
              intent: pendingAction,
              applied: false,
              requiresConfirmation: false,
              pendingAction: null,
              timestamp: new Date().toISOString(),
            },
          });
        }

        // Nếu đang có đề xuất REPLACE (VD đổi khách sạn Ngày 1) và người dùng phản hồi mở rộng phạm vi
        // ("thay cho toàn lịch trình", "đổi cả chuyến", "tất cả các ngày") → giữ nguyên target/replacement cũ, chỉ nâng scope = "ALL_TRIP"
        const msgNoTone = (message || "")
          .toLowerCase()
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .replace(/đ/g, "d")
          .trim();
        const isWholeTripScopeFollowUp =
          pendingAction.action === "REPLACE" &&
          /(?:toan\s*(?:bo\s*)?(?:lich\s*trinh|chuyen\s*di)|ca\s*(?:lich\s*trinh|chuyen\s*di)|tat\s*ca\s*(?:cac\s*)?(?:ngay|dem)|ca\s*tuan|toan\s*chuyen)/.test(msgNoTone);

        if (isWholeTripScopeFollowUp) {
          const updatedAction = {
            ...pendingAction,
            scope: "ALL_TRIP" as const,
            usePendingTarget: true,
          };
          const preview = await previewItineraryEdit(itineraryId, updatedAction, message, history);
          if (!preview.canApply) {
            return res.json({
              data: {
                response: preview.message,
                intent: updatedAction,
                applied: false,
                requiresConfirmation: false,
                pendingAction: null,
                timestamp: new Date().toISOString(),
              },
            });
          }
          return res.json({
            data: {
              response: preview.message,
              intent: updatedAction,
              applied: false,
              requiresConfirmation: true,
              pendingAction: preview.action,
              summary: preview.summary,
              timestamp: new Date().toISOString(),
            },
          });
        }
        // Nếu người dùng phản hồi đính chính / từ chối đề xuất cũ (VD: "không ý là...", "ý là món khác", "ngán lắm")
        // hoặc hỏi câu khác → hủy bỏ pendingAction cũ và phân tích yêu cầu mới có kế thừa ngữ cảnh.
      }

      // Giữ nguyên lời người dùng. LLM cần cả câu đính chính/so sánh, không phải
      // một phiên bản đã bị regex cắt mất ngữ cảnh.
      const effectiveMessage = message || "";

      // B. LLM phân loại với lịch sử và đề xuất đang chờ (nếu có):
      const itinerarySnapshot = formatItinerarySnapshot(trip);
      const isUserAsking = /cái nào|cai nao|mắc nhất|mac nhat|đắt nhất|dat nhat|rẻ nhất|re nhat|là gì|la gi|là sao|la sao|thế nào|the nao|\?/.test(message || "");
      const msgLowerNoTone = (message || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");
      const hasNewDayOrHotel = /\b(ngay\s*\d+|ngay cuoi|hom cuoi|ngay ve|dem cuoi|ngay dau|hom dau|khach san|hotel|homestay)\b/.test(msgLowerNoTone);
      const intentHistory = (pendingAction?.action && !isUserAsking && !hasNewDayOrHotel)
        ? [...history.slice(-4), { role: "system", content: `ĐỀ XUẤT ĐANG CHỜ: ${pendingAction.action} | hoạt động: ${pendingAction.target || "không rõ"} | ngày: ${pendingAction.dayIndex || "không rõ"}.` }]
        : history;
      let action = await classifyEditIntent(effectiveMessage, intentHistory, itinerarySnapshot);

      // LLM quyết định liệu đây có phải lời tiếp nối đề xuất cũ. Backend chỉ
      // ghép lại ID nội bộ khi action HIỆN TẠI chưa tự chỉ định target mới cụ thể.
      const curTargetNorm = (action.target || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/đ/g, "d")
        .trim();
      const isGenericOrPronounTarget =
        !curTargetNorm ||
        /^(no|cai do|quan do|diem do|cho do|hoat dong do|cai nay|cai khac|bat ky|bat cu|pending)$/.test(curTargetNorm);

      const msgNormCtrl = (message || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/đ/g, "d");
      const isAskingHotelCtrl = /khach san|hotel|homestay|resort|nha nghi|luu tru/.test(msgNormCtrl);
      const isAskingFoodCtrl = !isAskingHotelCtrl && /\b(quan an|nha hang|bua trua|bua toi|bua sang|an trua|an toi|an sang|cafe|ca phe)\b/.test(msgNormCtrl);
      const hasExplicitDayInMsg = /\b(ngay\s*\d+|ngay cuoi|hom cuoi|ngay ve|dem cuoi|ngay dau|hom dau|ngay dau tien)\b/.test(msgNormCtrl);
      const pendingCategoryMismatch = Boolean(
        hasExplicitDayInMsg ||
        (isAskingHotelCtrl && pendingAction?.targetCategory && pendingAction.targetCategory !== "HOTEL") ||
        (isAskingFoodCtrl && pendingAction?.targetCategory === "HOTEL")
      );

      if (action.action === "REPLACE" && pendingAction?.target && isGenericOrPronounTarget && !pendingCategoryMismatch) {
        // Chỉ lấy ngữ cảnh từ tin nhắn trước của Assistant khi target hiện tại đang mơ hồ/đại từ,
        // TUYỆT ĐỐI không ghi đè khi người dùng đã nêu rõ tên địa điểm mới hoặc chuyển sang loại hình khác (VD: từ cafe sang khách sạn).
        const lastAssistantMsg = [...(history || [])].reverse().find((h) => h.role === "assistant")?.content || "";
        const quotedMatch = lastAssistantMsg.match(/["“]([^"”]+)["”]/);
        if (quotedMatch && quotedMatch[1] && quotedMatch[1] !== pendingAction.target) {
          action.target = quotedMatch[1];
          action.targetItemId = undefined;
          action.usePendingTarget = false;
        }
      }

      const hasSpecificNewTarget = Boolean(
        action.target &&
        action.target !== "bất kỳ" &&
        action.target !== "pending" &&
        action.target !== pendingAction?.target
      );
      if (action.usePendingTarget && pendingAction?.targetItemId && !hasSpecificNewTarget && !pendingCategoryMismatch) {
        action.targetItemId = pendingAction.targetItemId;
        action.target = pendingAction.target;
        action.targetCategory = pendingAction.targetCategory;
        action.dayIndex = pendingAction.dayIndex;
        action.usePendingTarget = true;
      }
      if (action.action !== "NONE") {
        // Tạo câu hỏi xác nhận kèm bản xem trước (Preview)
        const preview = await previewItineraryEdit(itineraryId, action, message, history);
        if (!preview.canApply) {
          return res.json({
            data: {
              response: preview.message,
              intent: action,
              applied: false,
              requiresConfirmation: false,
              pendingAction: null,
              timestamp: new Date().toISOString(),
            },
          });
        }

        return res.json({
          data: {
            response: preview.message,
            intent: action,
            applied: false,
            requiresConfirmation: true,
            pendingAction: preview.action,
            summary: preview.summary,
            timestamp: new Date().toISOString(),
          },
        });
      }

      // LLM chủ động hỏi lại khi cần làm rõ ý định của người dùng TRONG THAO TÁC SỬA LỊCH
      // (chỉ hỏi lại khi người dùng có ý định chỉnh sửa lịch trình nhưng thiếu thông tin; TUYỆT ĐỐI KHÔNG chặn khi người dùng hỏi han, thắc mắc thông tin)
      const isQuestionOrInquiry = /là gì|la gi|là sao|la sao|thế nào|the nao|có gì|co gi|ở đâu|o dau|mấy giờ|may gio|bao nhiêu|bao nhieu|như thế nào|nhu the nao|tại sao|tai sao|sao lại|sao lai|\?/.test(message || "");
      if (action.action === "NONE" && action.clarificationQuestion && !isQuestionOrInquiry) {
        return res.json({
          data: {
            response: action.clarificationQuestion,
            intent: action,
            applied: false,
            requiresConfirmation: false,
            pendingAction: null,
            timestamp: new Date().toISOString(),
          },
        });
      }

      // action === NONE → LLM trả lời/hỏi lại theo đúng ngữ cảnh hội thoại (tuyệt đối không chỉnh sửa lịch trình).
      const response = await chatWithContext(message, history, { itineraryId, searchCriteria: action.searchCriteria });
      return res.json({
        data: {
          response,
          intent: action,
          applied: false,
          requiresConfirmation: false,
          pendingAction: null,
          timestamp: new Date().toISOString(),
        },
      });
    }

    const response = await chatWithContext(message, history);
    res.json({
      data: { response, timestamp: new Date().toISOString() },
    });
  } catch (error) {
    next(error);
  }
};

// ============================================================
// POST /api/planner/recommend
// ============================================================
export const recommend = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { weights = RecommendationEngine.DEFAULT_WEIGHTS, limit = 10 } = req.body;
    const places = await prisma.place.findMany();
    const rankings = RecommendationEngine.rankAll(places, weights);

    rankings.destinations = rankings.destinations.slice(0, parseInt(limit as string));
    rankings.restaurants = rankings.restaurants.slice(0, parseInt(limit as string));
    rankings.hotels = rankings.hotels.slice(0, parseInt(limit as string));

    res.json({
      data: rankings,
      meta: { inputWeights: weights, normalizedWeights: RecommendationEngine.normalizeWeights(weights) },
    });
  } catch (error) {
    next(error);
  }
};

// ============================================================
// GET /api/planner/presets
// ============================================================
export const getPresets = (_req: Request, res: Response) => {
  res.json({
    data: {
      budget: { name: "Tiết kiệm", weights: { cost: 0.6, food: 0.2, shopping: 0.1, entertainment: 0.1 } },
      foodie: { name: "Ẩm thực", weights: { cost: 0.1, food: 0.6, shopping: 0.1, entertainment: 0.2 } },
      explorer: { name: "Khám phá", weights: { cost: 0.15, food: 0.15, shopping: 0.1, entertainment: 0.6 } },
      balanced: { name: "Cân bằng", weights: { cost: 0.25, food: 0.25, shopping: 0.25, entertainment: 0.25 } },
    },
  });
};

// ============================================================
// POST /api/planner/compare-weights
// ============================================================
export const compareWeights = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { weightSets } = req.body;
    if (!weightSets || !Array.isArray(weightSets) || weightSets.length < 2) {
      return res.status(400).json({ error: "Cần ít nhất 2 bộ weight." });
    }
    const places = await prisma.place.findMany();
    const comparisons = weightSets.map((ws: any) => {
      const rankings = RecommendationEngine.rankAll(places, ws.weights);
      return {
        name: ws.name,
        weights: RecommendationEngine.normalizeWeights(ws.weights),
        topDestinations: rankings.destinations.slice(0, 5),
        topRestaurants: rankings.restaurants.slice(0, 3),
        topHotel: rankings.hotels[0] || null,
      };
    });
    res.json({ data: comparisons });
  } catch (error) {
    next(error);
  }
};
