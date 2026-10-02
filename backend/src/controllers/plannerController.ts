import { Request, Response, NextFunction } from 'express';
import { prisma } from '../db/prismaClient';
import { RecommendationEngine } from '../services/recommendationEngine';
import geminiService from '../services/geminiService';

export const recommend = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const {
      weights = RecommendationEngine.DEFAULT_WEIGHTS,
      filters = {},
      context = {},
      limit = 10,
    } = req.body;

    const places = await prisma.place.findMany();

    const rankings = RecommendationEngine.rankAll(places, weights, context);

    rankings.destinations = rankings.destinations.slice(0, parseInt(limit as string));
    rankings.restaurants = rankings.restaurants.slice(0, parseInt(limit as string));
    rankings.hotels = rankings.hotels.slice(0, parseInt(limit as string));

    res.json({
      data: rankings,
      meta: {
        inputWeights: weights,
        normalizedWeights: RecommendationEngine.normalizeWeights(weights),
        filtersApplied: Object.keys(filters).length > 0,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getPresets = (req: Request, res: Response) => {
  // Just hardcode a few as in the original
  const presets = {
    budget: { name: 'Tiết kiệm', weights: { cost: 0.6, food: 0.2, shopping: 0.1, entertainment: 0.1 } },
    foodie: { name: 'Ẩm thực', weights: { cost: 0.1, food: 0.6, shopping: 0.1, entertainment: 0.2 } },
    balanced: { name: 'Cân bằng', weights: { cost: 0.25, food: 0.25, shopping: 0.25, entertainment: 0.25 } }
  };
  res.json({ data: presets });
};

export const generate = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const {
      startDate,
      endDate,
      numberOfDays,
      numberOfPeople = 1,
      budget,
      weights = RecommendationEngine.DEFAULT_WEIGHTS,
      travelStyle = 'moderate',
      interests = [],
      startLocation,
    } = req.body;

    if (!startDate || !endDate) {
      return res.status(400).json({ error: 'startDate and endDate are required' });
    }

    const days = numberOfDays || Math.ceil(
      (new Date(endDate).getTime() - new Date(startDate).getTime()) / (1000 * 60 * 60 * 24)
    ) + 1;

    const places = await prisma.place.findMany();
    const rankings = RecommendationEngine.rankAll(places, weights, { budget, numberOfDays: days });

    let aiItinerary = null;
    try {
      aiItinerary = await geminiService.generateItinerary({
        destinations: rankings.destinations.slice(0, 15).map(d => d.place),
        restaurants: rankings.restaurants.slice(0, 10).map(r => r.place),
        hotels: rankings.hotels.slice(0, 5).map(h => h.place),
        startDate,
        endDate,
        numberOfDays: days,
        numberOfPeople,
        budget,
        weights,
        travelStyle,
        interests,
        startLocation,
      });
    } catch (aiError: any) {
      console.warn('AI enhancement failed:', aiError.message);
    }

    // Since we map Trip to Itinerary, we create an Itinerary here
    let user = await prisma.user.findFirst();
    if (!user) {
      user = await prisma.user.create({ data: { email: 'dummy@example.com', name: 'Dummy User' } });
    }

    const trip = await prisma.itinerary.create({
      data: {
        title: aiItinerary?.title || ("Chuyến đi " + days + " ngày"),
        city: 'Vietnam',
        days: days,
        people: numberOfPeople,
        totalBudgetVnd: aiItinerary?.totalEstimatedCost || budget || null,
        userId: user.id
      }
    });

    res.status(201).json({
      data: {
        trip,
        aiItinerary,
        rankings: {
          topDestinations: rankings.destinations.slice(0, 5),
          topRestaurants: rankings.restaurants.slice(0, 5),
          topHotels: rankings.hotels.slice(0, 3),
        },
      },
      meta: {
        aiEnhanced: !!aiItinerary,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const chat = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { message, history = [] } = req.body;
    if (!message) {
      return res.status(400).json({ error: 'message is required' });
    }
    const result = await geminiService.chat(message, history);
    res.json({ data: result });
  } catch (error) {
    next(error);
  }
};

export const optimize = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const trip = await prisma.itinerary.findUnique({ where: { id: req.params.tripId } });
    if (!trip) {
      return res.status(404).json({ error: 'Trip not found' });
    }
    // We don't have itinerary JSON stored directly in schema in a single field, so we just pass dummy
    const optimized = await geminiService.optimizeItinerary({}, req.body.constraints);
    res.json({ data: optimized });
  } catch (error) {
    next(error);
  }
};

export const aiRecommend = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { preferences, context } = req.body;
    const places = await prisma.place.findMany();
    const result = await geminiService.getRecommendations({
      userPreferences: preferences,
      availableDestinations: places,
      context,
    });
    res.json({ data: result });
  } catch (error) {
    next(error);
  }
};

export const compareWeights = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { weightSets } = req.body;
    if (!weightSets || !Array.isArray(weightSets) || weightSets.length < 2) {
      return res.status(400).json({ error: 'Provide at least 2 weight sets' });
    }
    const places = await prisma.place.findMany();
    
    const comparisons = weightSets.map(ws => {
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
