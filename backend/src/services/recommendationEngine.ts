import { Place, PlaceCategory } from '@prisma/client';

export interface WeightOptions {
  cost: number;
  food: number;
  shopping: number;
  entertainment: number;
}

export interface RecommendationContext {
  maxEntryFee?: number;
  maxAvgPrice?: number;
  maxRestaurantPrice?: number;
  maxHotelPrice?: number;
  budget?: { total: number; perDay?: number };
  numberOfDays?: number;
  userLocation?: { lat: number; lng: number };
}

export interface ScoredPlace {
  place: Partial<Place>;
  score: number;
  scoreBreakdown: WeightOptions;
  appliedWeights: WeightOptions;
  matchReasons?: string[];
}

export class RecommendationEngine {
  static DEFAULT_WEIGHTS: WeightOptions = {
    cost: 0.25,
    food: 0.25,
    shopping: 0.25,
    entertainment: 0.25,
  };

  static CATEGORY_INTEREST_MAP: Record<string, Partial<WeightOptions>> = {
    beach: { entertainment: 0.8, cost: 0.1, food: 0.1 },
    mountain: { entertainment: 0.7, cost: 0.2, food: 0.1 },
    city: { entertainment: 0.3, shopping: 0.3, food: 0.3, cost: 0.1 },
    countryside: { entertainment: 0.5, cost: 0.3, food: 0.2 },
    island: { entertainment: 0.7, cost: 0.1, food: 0.2 },
    historical: { entertainment: 0.6, cost: 0.2, food: 0.1, shopping: 0.1 },
    cultural: { entertainment: 0.5, cost: 0.2, food: 0.2, shopping: 0.1 },
    entertainment: { entertainment: 0.9, cost: 0.05, food: 0.05 },
    shopping: { shopping: 0.8, cost: 0.1, food: 0.05, entertainment: 0.05 },
    food: { food: 0.8, cost: 0.1, entertainment: 0.05, shopping: 0.05 },
  };

  static TAG_RELEVANCE: Record<string, keyof WeightOptions> = {
    food: 'food', street_food: 'food', seafood: 'food', coffee: 'food',
    pho: 'food', bun_cha: 'food', banh_mi: 'food', local_food: 'food',
    royal_cuisine: 'food', breakfast: 'food', lunch: 'food', night: 'food',
    cafe: 'food', egg_coffee: 'food',

    shopping: 'shopping', market: 'shopping', souvenir: 'shopping',
    tailor: 'shopping', handicraft: 'shopping', night_market: 'shopping',

    adventure: 'entertainment', diving: 'entertainment', snorkeling: 'entertainment',
    trekking: 'entertainment', cruise: 'entertainment', theme_park: 'entertainment',
    cable_car: 'entertainment', kite_surfing: 'entertainment', surfing: 'entertainment',
    nightlife: 'entertainment', bar: 'entertainment', show: 'entertainment',
    photography: 'entertainment', boat: 'entertainment', motorcycle: 'entertainment',
    road_trip: 'entertainment',

    nature: 'cost', temple: 'cost', walking: 'cost', lake: 'cost',
    landmark: 'cost', pagoda: 'cost', spiritual: 'cost', sunrise: 'cost',
    countryside: 'cost', scenic: 'cost',
  };

  static normalizeWeights(weights: Partial<WeightOptions>): WeightOptions {
    const w = { ...RecommendationEngine.DEFAULT_WEIGHTS, ...weights };
    const sum = w.cost + w.food + w.shopping + w.entertainment;

    if (sum === 0) return { ...RecommendationEngine.DEFAULT_WEIGHTS };

    return {
      cost: w.cost / sum,
      food: w.food / sum,
      shopping: w.shopping / sum,
      entertainment: w.entertainment / sum,
    };
  }

  static scorePlace(place: Place, weights: Partial<WeightOptions>, context: RecommendationContext = {}): ScoredPlace {
    if (place.category === PlaceCategory.RESTAURANT) {
      return this.scoreRestaurant(place, weights, context);
    } else if (place.category === PlaceCategory.HOTEL) {
      return this.scoreHotel(place, weights, context);
    } else {
      return this.scoreDestination(place, weights, context);
    }
  }

  static scoreDestination(destination: Place, weights: Partial<WeightOptions>, context: RecommendationContext = {}): ScoredPlace {
    const normalizedWeights = RecommendationEngine.normalizeWeights(weights);
    const scores = { cost: 0, food: 0, shopping: 0, entertainment: 0 };

    const categoryMap = RecommendationEngine.CATEGORY_INTEREST_MAP[destination.category.toLowerCase()] || {};
    for (const [key, value] of Object.entries(categoryMap)) {
      scores[key as keyof WeightOptions] += (value as number) * 30;
    }

    if (destination.tags && destination.tags.length > 0) {
      const tagCounts = { cost: 0, food: 0, shopping: 0, entertainment: 0 };
      destination.tags.forEach(tag => {
        const relevance = RecommendationEngine.TAG_RELEVANCE[tag.toLowerCase()];
        if (relevance) tagCounts[relevance]++;
      });

      const maxTags = Math.max(1, ...Object.values(tagCounts));
      for (const key of Object.keys(scores)) {
        scores[key as keyof WeightOptions] += (tagCounts[key as keyof WeightOptions] / maxTags) * 25;
      }
    }

    if (destination.entryFee !== undefined && destination.entryFee !== null) {
      const maxFee = context.maxEntryFee || 1000000;
      const costScore = Math.max(0, 1 - (destination.entryFee / maxFee));
      scores.cost += costScore * 20;
    }

    const priceRange: any = destination.priceRange;
    if (priceRange && typeof priceRange.min === 'number' && typeof priceRange.max === 'number') {
      const avgPrice = (priceRange.min + priceRange.max) / 2;
      const maxPrice = context.maxAvgPrice || 5000000;
      const priceScore = Math.max(0, 1 - (avgPrice / maxPrice));
      scores.cost += priceScore * 10;
    }

    const ratingScore = (destination.rating || 0) / 5;
    const popularityScore = 0.5; // (destination.popularity || 0) / 100;
    const qualityScore = (ratingScore * 0.6 + popularityScore * 0.4) * 15;

    for (const key of Object.keys(scores)) {
      scores[key as keyof WeightOptions] += qualityScore * normalizedWeights[key as keyof WeightOptions];
    }

    const features: any = destination.features;
    if (features) {
      if (features.budget || features.free) scores.cost += 3;
    }

    if (context.budget && priceRange) {
      const budgetPerDay = context.budget.perDay || context.budget.total / (context.numberOfDays || 1);
      if (priceRange.max > budgetPerDay * 0.5) {
        scores.cost *= 0.5;
      }
    }

    if (context.userLocation && destination.latitude && destination.longitude) {
      const distance = RecommendationEngine.calculateDistance(
        context.userLocation.lat, context.userLocation.lng,
        destination.latitude, destination.longitude
      );
      if (distance > 500) {
        const distancePenalty = Math.min(0.3, (distance - 500) / 3000);
        scores.cost -= distancePenalty * 10;
      }
    }

    const totalScore = (
      scores.cost * normalizedWeights.cost +
      scores.food * normalizedWeights.food +
      scores.shopping * normalizedWeights.shopping +
      scores.entertainment * normalizedWeights.entertainment
    );

    const normalizedTotal = Math.min(100, Math.max(0, totalScore));

    return {
      place: {
        id: destination.id,
        name: destination.name,
        category: destination.category,
        city: destination.city,
        rating: destination.rating,
        priceRange: destination.priceRange,
        entryFee: destination.entryFee,
      },
      score: Math.round(normalizedTotal * 100) / 100,
      scoreBreakdown: {
        cost: Math.round(scores.cost * 100) / 100,
        food: Math.round(scores.food * 100) / 100,
        shopping: Math.round(scores.shopping * 100) / 100,
        entertainment: Math.round(scores.entertainment * 100) / 100,
      },
      appliedWeights: normalizedWeights,
      matchReasons: RecommendationEngine.generateMatchReasons(scores, normalizedWeights, destination),
    };
  }

  static scoreRestaurant(restaurant: Place, weights: Partial<WeightOptions>, context: RecommendationContext = {}): ScoredPlace {
    const normalizedWeights = RecommendationEngine.normalizeWeights(weights);
    const scores = { cost: 0, food: 0, shopping: 0, entertainment: 0 };

    scores.food += 40;

    const details: any = restaurant.details || {};
    const cuisineType: string[] = details.cuisineType || [];

    const cuisineScores: Record<string, Partial<WeightOptions>> = {
      vietnamese: { food: 10 },
      seafood: { food: 8, entertainment: 2 },
      street_food: { food: 10, cost: 8 },
      vegetarian: { food: 6, cost: 4 },
      international: { food: 6, entertainment: 4 },
      fusion: { food: 8, entertainment: 4 },
      cafe: { food: 4, entertainment: 6 },
      bar: { entertainment: 10, food: 2 },
      bakery: { food: 6 },
      dessert: { food: 6, entertainment: 2 },
    };

    cuisineType.forEach(type => {
      const s = cuisineScores[type] || {};
      for (const [key, value] of Object.entries(s)) {
        scores[key as keyof WeightOptions] += value as number;
      }
    });

    const priceRange: any = restaurant.priceRange;
    if (priceRange) {
      const avgPrice = priceRange.avgPerPerson || (priceRange.min + priceRange.max) / 2;
      const maxPrice = context.maxRestaurantPrice || 500000;
      const costScore = Math.max(0, 1 - (avgPrice / maxPrice));
      scores.cost += costScore * 20;
    }

    const ratingScore = (restaurant.rating || 0) / 5;
    scores.food += ratingScore * 10;

    const features: any = restaurant.features;
    if (features) {
      if (features.outdoorSeating) scores.entertainment += 3;
      if (features.delivery) scores.cost += 2;
      if (features.reservation) scores.entertainment += 2;
    }

    if (restaurant.tags) {
      restaurant.tags.forEach(tag => {
        if (['iconic', 'historic', 'Bourdain', 'Obama'].includes(tag)) scores.entertainment += 5;
        if (['street_food', 'local', 'traditional'].includes(tag)) scores.cost += 3;
        if (['trendy', 'fusion', 'fine_dining'].includes(tag)) scores.entertainment += 4;
      });
    }

    const totalScore = (
      scores.cost * normalizedWeights.cost +
      scores.food * normalizedWeights.food +
      scores.shopping * normalizedWeights.shopping +
      scores.entertainment * normalizedWeights.entertainment
    );

    const normalizedTotal = Math.min(100, Math.max(0, totalScore));

    return {
      place: {
        id: restaurant.id,
        name: restaurant.name,
        category: restaurant.category,
        city: restaurant.city,
        rating: restaurant.rating,
        priceRange: restaurant.priceRange,
      },
      score: Math.round(normalizedTotal * 100) / 100,
      scoreBreakdown: {
        cost: Math.round(scores.cost * 100) / 100,
        food: Math.round(scores.food * 100) / 100,
        shopping: Math.round(scores.shopping * 100) / 100,
        entertainment: Math.round(scores.entertainment * 100) / 100,
      },
      appliedWeights: normalizedWeights,
    };
  }

  static scoreHotel(hotel: Place, weights: Partial<WeightOptions>, context: RecommendationContext = {}): ScoredPlace {
    const normalizedWeights = RecommendationEngine.normalizeWeights(weights);
    const scores = { cost: 0, food: 0, shopping: 0, entertainment: 0 };

    const priceRange: any = hotel.priceRange;
    if (priceRange) {
      const avgPrice = (priceRange.min + priceRange.max) / 2;
      const maxPrice = context.maxHotelPrice || 10000000;
      const costScore = Math.max(0, 1 - (avgPrice / maxPrice));
      scores.cost += costScore * 40;
    }

    const details: any = hotel.details || {};
    const starRating = details.starRating;
    if (starRating) {
      scores.entertainment += (starRating / 5) * 20;
      scores.cost += ((5 - starRating) / 5) * 10;
    }

    const hotelType = details.hotelType;
    const typeScores: Record<string, Partial<WeightOptions>> = {
      hotel: { cost: 5, entertainment: 5 },
      resort: { entertainment: 15, food: 5 },
      hostel: { cost: 15 },
      homestay: { cost: 12, entertainment: 5 },
      villa: { entertainment: 12 },
      apartment: { cost: 10 },
      guesthouse: { cost: 12 },
    };

    const ts = typeScores[hotelType] || {};
    for (const [key, value] of Object.entries(ts)) {
      scores[key as keyof WeightOptions] += value as number;
    }

    const amenities: string[] = details.amenities || [];
    if (amenities) {
      const amenityScores: Record<string, Partial<WeightOptions>> = {
        pool: { entertainment: 5 },
        spa: { entertainment: 5 },
        gym: { entertainment: 3 },
        restaurant: { food: 5 },
        bar: { entertainment: 4 },
        breakfast: { food: 4, cost: 3 },
        wifi: { cost: 2 },
        parking: { cost: 2 },
      };

      amenities.forEach(amenity => {
        const as = amenityScores[amenity] || {};
        for (const [key, value] of Object.entries(as)) {
          scores[key as keyof WeightOptions] += value as number;
        }
      });
    }

    const ratingScore = (hotel.rating || 0) / 5;
    for (const key of Object.keys(scores)) {
      scores[key as keyof WeightOptions] += ratingScore * 5 * normalizedWeights[key as keyof WeightOptions];
    }

    const totalScore = (
      scores.cost * normalizedWeights.cost +
      scores.food * normalizedWeights.food +
      scores.shopping * normalizedWeights.shopping +
      scores.entertainment * normalizedWeights.entertainment
    );

    const normalizedTotal = Math.min(100, Math.max(0, totalScore));

    return {
      place: {
        id: hotel.id,
        name: hotel.name,
        category: hotel.category,
        city: hotel.city,
        rating: hotel.rating,
        priceRange: hotel.priceRange,
      },
      score: Math.round(normalizedTotal * 100) / 100,
      scoreBreakdown: {
        cost: Math.round(scores.cost * 100) / 100,
        food: Math.round(scores.food * 100) / 100,
        shopping: Math.round(scores.shopping * 100) / 100,
        entertainment: Math.round(scores.entertainment * 100) / 100,
      },
      appliedWeights: normalizedWeights,
    };
  }

  static rankAll(places: Place[], weights: Partial<WeightOptions>, context: RecommendationContext = {}) {
    const destinations = places.filter(p => p.category === PlaceCategory.ATTRACTION || p.category === PlaceCategory.ACTIVITY);
    const restaurants = places.filter(p => p.category === PlaceCategory.RESTAURANT);
    const hotels = places.filter(p => p.category === PlaceCategory.HOTEL);

    const scoredDestinations = destinations
      .map(d => RecommendationEngine.scoreDestination(d, weights, context))
      .sort((a, b) => b.score - a.score);

    const scoredRestaurants = restaurants
      .map(r => RecommendationEngine.scoreRestaurant(r, weights, context))
      .sort((a, b) => b.score - a.score);

    const scoredHotels = hotels
      .map(h => RecommendationEngine.scoreHotel(h, weights, context))
      .sort((a, b) => b.score - a.score);

    const normalizedWeights = RecommendationEngine.normalizeWeights(weights);
    const dominantWeight = Object.entries(normalizedWeights)
      .sort(([, a], [, b]) => b - a)[0];

    return {
      destinations: scoredDestinations,
      restaurants: scoredRestaurants,
      hotels: scoredHotels,
      summary: {
        totalItems: destinations.length + restaurants.length + hotels.length,
        dominantPreference: dominantWeight[0],
        dominantPreferenceWeight: dominantWeight[1],
        appliedWeights: normalizedWeights,
      },
      topPicks: {
        destination: scoredDestinations[0] || null,
        restaurant: scoredRestaurants[0] || null,
        hotel: scoredHotels[0] || null,
      },
    };
  }

  static generateMatchReasons(scores: any, weights: any, item: any) {
    const reasons = [];
    if (scores.food > 15 && weights.food > 0.2) reasons.push('Phù hợp với sở thích ẩm thực');
    if (scores.cost > 15 && weights.cost > 0.2) reasons.push('Chi phí phải chăng');
    if (scores.shopping > 10 && weights.shopping > 0.2) reasons.push('Có cơ hội mua sắm tốt');
    if (scores.entertainment > 15 && weights.entertainment > 0.2) reasons.push('Giải trí hấp dẫn');
    if (item.rating >= 4.5) reasons.push(`Đánh giá cao (${item.rating}/5)`);
    return reasons;
  }

  static calculateDistance(lat1: number, lng1: number, lat2: number, lng2: number) {
    const R = 6371; 
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLng = (lng2 - lng1) * Math.PI / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
      Math.sin(dLng / 2) * Math.sin(dLng / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }
}

export default RecommendationEngine;
