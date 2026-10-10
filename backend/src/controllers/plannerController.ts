import { Request, Response, NextFunction } from "express";
import { prisma } from "../db/prismaClient";
import { RecommendationEngine } from "../services/recommendationEngine";
import { generateTripPlan, chatWithContext, PlannerResult, CityDataUnavailableError } from "../services/plannerService";
import { checkLLMStatus } from "../services/llmService";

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

    const result: PlannerResult = await generateTripPlan({
      message,
      city,
      days,
      people,
      budget,
      interests,
      enableCritic,
    });

    // Lưu vào DB
    let user = await prisma.user.findFirst();
    if (!user) {
      user = await prisma.user.create({ data: { email: "guest@travel.ai", name: "Guest" } });
    }

    const itinerary = await prisma.itinerary.create({
      data: {
        title: result.itinerary.title,
        city: result.intent.city,
        days: result.intent.days,
        people: result.intent.people,
        totalBudgetVnd: result.itinerary.totalCost || null,
        userId: user.id,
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
              })),
            },
          })),
        },
      },
    });

    // Response bao gồm cả validation errors, unmet requirements và metadata pipeline
    res.status(201).json({
      data: {
        itineraryId: itinerary.id,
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
      return res.status(422).json({ error: error.message, city: error.city });
    }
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
// POST /api/planner/chat
// ============================================================
export const chat = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { message, history = [] } = req.body;
    if (!message) {
      return res.status(400).json({ error: 'Thiếu trường "message".' });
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
