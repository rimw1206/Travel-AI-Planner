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
  isIncompleteTemporalMessage,
  normalized,
  hasExplicitEditRequest,
  parseVnd,
  peopleFrom,
  isAdditivePeopleRequest,
  daysFromDuration,
  isAdditiveDaysRequest,
  isRemoveDaysRequest,
} from "../services/itineraryEditor";
import { AuthUser, signGuestTripToken, verifyGuestTripToken } from "../middleware/auth";
import { cityFromMessage, detectAnyCityCandidate } from "../services/planner/intentAgent";
import { resolveInputIntent, generateConsultativeAdvice } from "../services/planner/intentResolver";
import { getSystemSettings } from "../services/settingsService";

/** Regex chốt chặn số ngày — GIỐNG hệt frontend (page.tsx) để không lệch khi sửa. */
export const DAY_COUNT_RE = /(\d+)\s*(?:ngày|ngay|đêm|dem|n\b)/i;

/** Chặn đề xuất có tên địa điểm không hề xuất hiện trong lời người dùng (trừ các câu hỏi quan hệ/so sánh/phản hồi đề xuất cũ). */
function hasUserGrounding(message: string, hasPending: boolean, ...values: Array<string | undefined>): boolean {
  const norm = normalized(message);

  // 1. Phản hồi tiếp nối cho đề xuất đang chờ (VD: "à thôi thay nó bằng cái khác đi", "hơi đắt cái nào rẻ hơn đi")
  if (hasPending && /(?:thay|doi|thoi|a thoi|re hon|dat|mac|khac|bot|giam|khong lay|mon khac|quan khac)/i.test(norm)) {
    return true;
  }

  // 2. Truy vấn tương đối / so sánh / vị trí trên lịch trình (VD: "bớt hoạt động chi phí cao nhất", "xóa hoạt động đầu ngày 1")
  if (/(?:cao nhat|dat nhat|mac nhat|re nhat|re hon|dat hon|ton nhat|nhieu tien nhat|it tien nhat|dau tien|dau ngay|cuoi ngay|hoat dong dau|hoat dong cuoi|buoi sang|buoi trua|buoi chieu|buoi toi|dem ngay|ngay dau|ngay cuoi|cai nao|cai khac|thay no|doi no|xoa no|bo no)/i.test(norm)) {
    return true;
  }

  const ignored = new Set(["them", "thay", "doi", "hoat", "dong", "dia", "diem", "khac", "re", "hon", "bat", "ky", "quan", "an", "mon", "lat", "dalat"]);
  const messageTokens = new Set(norm.split(/\s+/).filter((token) => token.length >= 3));
  const entityTokens = values
    .flatMap((value) => normalized(value || "").split(/\s+/))
    .filter((token) => token.length >= 3 && !ignored.has(token));
  return entityTokens.some((token) => messageTokens.has(token));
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

    const hasDaysInMessage = explicitDays > 0 || DAY_COUNT_RE.test(message);
    const detectedCity = explicitCity || cityFromMessage(message);
    const candidateCity = detectedCity || detectAnyCityCandidate(message);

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
    const finalDays =
      explicitDays ||
      (message.match(DAY_COUNT_RE) ? parseInt(message.match(DAY_COUNT_RE)![1], 10) : 1);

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

    // Trọng số ưu tiên: User Personal Weights (nếu có) -> System Baseline Weights
    let userWeights: any = null;
    if (req.user?.id) {
      const dbUser = await prisma.user.findUnique({
        where: { id: req.user.id },
        select: { preferences: true },
      });
      if (dbUser?.preferences && typeof dbUser.preferences === "object") {
        userWeights = (dbUser.preferences as any).weights;
      }
    }
    const effectiveWeights = userWeights || settings.weights;

    const result: PlannerResult = await generateTripPlan({
      message,
      city: targetCity,
      days: finalDays,
      people,
      budget,
      interests,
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
        totalBudgetVnd: result.itinerary.totalCost || null,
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
                estimatedCostVnd: act.costVnd || null,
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

    const detectedCity = explicitCity || cityFromMessage(message);
    const candidateCity = detectedCity || detectAnyCityCandidate(message);

    const hasDaysInMessage = explicitDays > 0 || DAY_COUNT_RE.test(message);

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
    const finalDays = explicitDays || (message.match(DAY_COUNT_RE) ? parseInt(message.match(DAY_COUNT_RE)![1], 10) : 1);
    if (finalDays > settings.maxDays) {
      send("clarification", {
        code: "EXCEEDED_MAX_DAYS",
        ask_user: `Hệ thống hỗ trợ tối đa ${settings.maxDays} ngày. Bạn vui lòng chọn số ngày nhỏ hơn nhé!`,
        missing_fields: ["days"],
        suggestions: { days: [`${settings.maxDays} ngày`, "7 ngày", "5 ngày", "3 ngày 2 đêm"] },
      });
      return res.end();
    }

    // Trọng số ưu tiên: User Personal Weights (nếu có) -> System Baseline Weights
    let userWeightsStream: any = null;
    if (req.user?.id) {
      const dbUser = await prisma.user.findUnique({
        where: { id: req.user.id },
        select: { preferences: true },
      });
      if (dbUser?.preferences && typeof dbUser.preferences === "object") {
        userWeightsStream = (dbUser.preferences as any).weights;
      }
    }
    const effectiveWeightsStream = userWeightsStream || settings.weights;

    // Chạy pipeline với progress callback
    const result = await generateTripPlanWithProgress(
      {
        message,
        city: targetCity,
        days: finalDays,
        people,
        budget,
        interests,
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
        totalBudgetVnd: result.itinerary.totalCost || null,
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
                estimatedCostVnd: act.costVnd || null,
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

      const normMsg = (message || "").trim().toLowerCase();
      const isAgreement =
        confirmed === true ||
        /^(đúng|đồng ý|dong y|xác nhận|xac nhan|ok|oke|chấp nhận|chap nhan|áp dụng|ap dung|yes|y|chuẩn|chuan|được|duoc|thực hiện|thuc hien|tiến hành|tien hanh|ừ|uh|có|co)$/i.test(normMsg) ||
        /^(đồng ý|xác nhận|áp dụng|thực hiện|tiến hành)/i.test(normMsg);

      const isPureRejection =
        confirmed === false ||
        /^(hủy|huy|thôi|thoi|không|khong|hủy bỏ|huy bo|dừng|dung|bỏ qua|bo qua|giữ nguyên|giu nguyen|no|n|cancel)$/i.test(normMsg) ||
        /^(hủy|không áp dụng|thôi không)$/i.test(normMsg);

      // A. Nếu có pendingAction đang chờ xác nhận:
      if (pendingAction && typeof pendingAction === "object" && pendingAction.action) {
        if (isAgreement) {
          const applied = await applyItineraryEdit(itineraryId, pendingAction, message || "Xác nhận");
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
        // Nếu người dùng phản hồi đính chính / từ chối đề xuất cũ (VD: "không ý là...", "ý là món khác", "ngán lắm")
        // hoặc hỏi câu khác → hủy bỏ pendingAction cũ và phân tích yêu cầu mới có kế thừa ngữ cảnh.
      }

      // Giữ nguyên lời người dùng. LLM cần cả câu đính chính/so sánh, không phải
      // một phiên bản đã bị regex cắt mất ngữ cảnh.
      const effectiveMessage = message || "";

      // B. LLM phân loại với lịch sử và đề xuất đang chờ (nếu có):
      const itinerarySnapshot = formatItinerarySnapshot(trip);
      const intentHistory = pendingAction?.action
        ? [...history.slice(-4), { role: "system", content: `ĐỀ XUẤT ĐANG CHỜ: ${pendingAction.action} | hoạt động: ${pendingAction.target || "không rõ"} | ngày: ${pendingAction.dayIndex || "không rõ"}.` }]
        : history;
      let action = await classifyEditIntent(effectiveMessage, intentHistory, itinerarySnapshot);

      // Cập nhật targetDay nếu người dùng nêu rõ số ngày muốn xóa (VD: "bỏ ngày 3", "xóa ngày 2")
      const removeSpecificDayMatch = normalized(message || "").match(/(?:bo|bot|xoa|huy)\s+ngay\s*(\d{1,2})/);
      if (removeSpecificDayMatch) {
        const specDay = parseInt(removeSpecificDayMatch[1], 10);
        const currentDays = trip.itineraryDays.length || trip.days;
        action = {
          action: "ADJUST_DAYS",
          newDays: Math.max(1, currentDays - 1),
          targetDay: specDay,
          confidence: 1,
        };
      }

      // Các scalar mà người dùng đã nêu rõ là dữ liệu có cấu trúc (Direct fallback)
      const directPeople = peopleFrom(message || "");
      const directBudget = parseVnd(message || "");
      const userRequestedEdit = hasExplicitEditRequest(message || "");
      const msgNorm = normalized(message || "");

      if (userRequestedEdit && directPeople && /\b(?:nguoi|khach)\b/i.test(msgNorm)) {
        if (isAdditivePeopleRequest(message || "")) {
          action = { action: "ADJUST_PEOPLE", newPeople: trip.people + directPeople, confidence: 1 };
        } else {
          action = { action: "ADJUST_PEOPLE", newPeople: directPeople, confidence: 1 };
        }
      } else if (userRequestedEdit && directBudget && /(?:ngan sach|budget|han muc|chi phi)/i.test(msgNorm)) {
        action = { action: "ADJUST_BUDGET", newBudgetVnd: directBudget, confidence: 1 };
      }

      // Xử lý thêm ngày nếu LLM không bắt
      if (userRequestedEdit && !removeSpecificDayMatch && /\b(?:ngay|dem)\b/i.test(msgNorm) && !/\b(?:nguoi|khach)\b/i.test(msgNorm)) {
        const currentDays = trip.itineraryDays.length || trip.days;
        if (isAdditiveDaysRequest(message || "")) {
          const addDays = daysFromDuration(message || "") || 1;
          action = { action: "ADJUST_DAYS", newDays: currentDays + addDays, confidence: 1 };
        } else if (isRemoveDaysRequest(message || "") && action.action !== "ADJUST_DAYS") {
          const removeDays = daysFromDuration(message || "") || 1;
          action = { action: "ADJUST_DAYS", newDays: Math.max(1, currentDays - removeDays), confidence: 1 };
        } else if (/(?:doi|chuyen|thanh|sang)\s+\d+\s*ngay/.test(msgNorm)) {
          const days = daysFromDuration(message || "");
          if (days) action = { action: "ADJUST_DAYS", newDays: days, confidence: 1 };
        }
      }

      // Nếu LLM cũng trả ADJUST_PEOPLE additive nhưng không tính cộng → sửa lại
      if (action.action === "ADJUST_PEOPLE" && isAdditivePeopleRequest(message || "") && directPeople) {
        // LLM có thể đã tính đúng (newPeople > directPeople) hoặc sai (newPeople === directPeople)
        if (action.newPeople === directPeople && directPeople < trip.people) {
          action.newPeople = trip.people + directPeople;
        }
      }

      const hasPending = !!pendingAction?.action;
      const isPendingFollowUp = hasPending && /(?:thay|doi|thoi|a thoi|re hon|dat|mac|khac|bot|giam|khong lay|mon khac|quan khac)/i.test(normalized(message || ""));

      // Khi người dùng phản hồi tiếp nối hoặc LLM đánh dấu usePendingTarget
      if ((action.usePendingTarget || isPendingFollowUp) && pendingAction?.targetItemId) {
        action.targetItemId = pendingAction.targetItemId;
        action.target = pendingAction.target;
        action.targetCategory = pendingAction.targetCategory;
        action.dayIndex = pendingAction.dayIndex;
        action.usePendingTarget = true;
      }
      // Câu hỏi có thể được LLM suy luận/trả lời, nhưng không được cấp quyền
      // thực hiện một mutation nếu người dùng chưa yêu cầu chỉnh sửa trực tiếp.
      const mutatesItinerary = ["ADD", "REMOVE", "REPLACE", "ADJUST_TIME", "ADJUST_PEOPLE", "ADJUST_DAYS", "ADJUST_BUDGET", "REOPTIMIZE_ROUTE"].includes(action.action);
      if (mutatesItinerary && !hasExplicitEditRequest(message || "")) {
        const response = await chatWithContext(message, history, { itineraryId });
        return res.json({
          data: { response, intent: { action: "NONE" }, applied: false, requiresConfirmation: false, pendingAction: null, timestamp: new Date().toISOString() },
        });
      }
      // LLM có thể trả JSON đúng cú pháp nhưng nêu một địa điểm không liên quan.
      // Không có bằng chứng trong câu người dùng (hoặc tham chiếu pending rõ ràng)
      // thì dừng để hỏi lại, tuyệt đối không chọn đại từ cơ sở dữ liệu.
      const requiresEntityGrounding = ["ADD", "REMOVE", "REPLACE", "ADJUST_TIME"].includes(action.action);
      if (requiresEntityGrounding && !action.usePendingTarget && !hasUserGrounding(message || "", hasPending, action.target, action.replacement)) {
        return res.json({
          data: {
            response: "Mình chưa xác định chắc hoạt động/địa điểm bạn muốn chỉnh. Bạn nêu rõ tên điểm đến hoặc trả lời theo đề xuất ngay trước đó giúp mình nhé.",
            intent: { action: "NONE", clarificationQuestion: "Cần làm rõ hoạt động cần chỉnh." },
            applied: false,
            requiresConfirmation: false,
            pendingAction: null,
            timestamp: new Date().toISOString(),
          },
        });
      }
      if (action.action !== "NONE") {
        // Tạo câu hỏi xác nhận kèm bản xem trước (Preview)
        const preview = await previewItineraryEdit(itineraryId, action, message);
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

      // AI chủ động hỏi lại khi không đủ chắc chắn; không rơi sang gợi ý/tự sửa.
      if (action.action === "NONE" && action.clarificationQuestion) {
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

      // action === NONE: nếu câu nói dở dang chỉ có mốc thời gian -> chủ động hỏi làm rõ
      if (isIncompleteTemporalMessage(effectiveMessage)) {
        const norm = effectiveMessage.toLowerCase();
        const timeText = /cuoi/.test(norm)
          ? "đêm ngày cuối"
          : /dau/.test(norm)
          ? "ngày đầu"
          : (norm.match(/ngay\s*\d/i) ? norm.match(/ngay\s*\d/i)![0] : "thời điểm này");
        return res.json({
          data: {
            response: `Bạn muốn sắp xếp hoạt động gì vào ${timeText}? Bạn có thể cho mình biết cụ thể nhé (ví dụ: muốn đi dạo chợ đêm mua quà, ghé quán cafe view đẹp, hay ăn món gì đặc sản?).`,
            intent: action,
            applied: false,
            requiresConfirmation: false,
            pendingAction: null,
            timestamp: new Date().toISOString(),
          },
        });
      }

      // action === NONE → rơi xuống chat thường với ngữ cảnh lịch trình
      const response = await chatWithContext(message, history, { itineraryId });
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
