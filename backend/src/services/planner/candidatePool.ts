/**
 * Candidate Pool — DB Retrieval & Template Builder
 *
 * Truy vấn database để xây dựng pool các địa điểm phù hợp.
 * Sắp xếp ưu tiên theo meal preferences.
 */

import { prisma } from "../../db/prismaClient";
import { Place } from "@prisma/client";
import { ExtractedIntent, PlacePool, DayTemplate, SlotType, textOf, shuffle } from "./types";
import { sortByProximity } from "./routeOptimizer";

const CAFE_SNACK_TAGS = new Set([
  "coffee", "cafe", "dessert", "snack", "pastry", "sweet", "drinks", "milk", "tea", "cake",
]);

const CAFE_SNACK_TERMS = [
  "cà phê", "cafe", "coffee", "trà sữa", "tra sua", "sữa chua", "sua chua",
  "sữa đậu nành", "sửa đậu nành", "sữa nành", "sửa nành", "sinh tố", "nước ép",
  "chè", "che ", "kem", "tiệm bánh", "bakery", "bánh tráng", "banh trang", "ăn vặt",
  "an vat", "tráng miệng", "dessert", "xiên que", "cá viên"
];

export function isCafeOrSnackPlace(p: Place): boolean {
  if (p.tags.some((t) => CAFE_SNACK_TAGS.has(t.toLowerCase()))) return true;
  const name = p.name.toLowerCase();
  const desc = (p.description || "").toLowerCase();
  return CAFE_SNACK_TERMS.some((term) => name.includes(term) || desc.includes(term));
}

export async function buildPlacePool(intent: ExtractedIntent): Promise<PlacePool> {
  const allPlaces = await prisma.place.findMany({ where: { city: intent.city } });

  let hotels = allPlaces.filter((p) => p.category === "HOTEL");
  let attractions = allPlaces.filter((p) => p.category === "ATTRACTION" || p.category === "ACTIVITY");
  let restaurants = allPlaces.filter((p) => p.category === "RESTAURANT");

  // Never substitute accommodation from the trip city when the traveller
  // explicitly requested a hotel in another city.
  if (
    intent.spatialConstraints?.accommodationLocation &&
    intent.spatialConstraints.accommodationLocation !== intent.city
  ) {
    hotels = [];
  }
  if (
    intent.spatialConstraints?.diningLocation &&
    intent.spatialConstraints.diningLocation !== intent.city
  ) {
    // Preserve the requested food/drink location; never replace it with a
    // restaurant in the itinerary city.
    restaurants = [];
  }

  // ============================================================
  // 1. Spatial Anchoring cho Khách sạn (VD: gần "chợ đêm", "hồ xuân hương")
  // ============================================================
  const hotelNearQuery = intent.spatialConstraints?.hotelNear?.toLowerCase();
  if (hotelNearQuery) {
    // Tìm điểm neo địa lý trong database
    const anchorPlace = allPlaces.find((p) => textOf(p).includes(hotelNearQuery));
    if (anchorPlace && anchorPlace.latitude && anchorPlace.longitude) {
      console.log(`   📍 Neo địa lý khách sạn: Gần "${anchorPlace.name}" (${anchorPlace.latitude}, ${anchorPlace.longitude})`);
      hotels = sortByProximity(hotels, anchorPlace.latitude, anchorPlace.longitude);
    } else {
      hotels = shuffle(hotels);
    }
  } else {
    hotels = shuffle(hotels);
  }

  // ============================================================
  // 2. Ưu tiên Must-Visit Places và Slot-Specific Activities
  // ============================================================
  const mustVisitTerms = [
    ...(intent.mustVisitPlaces || []),
    ...(intent.activityPreferences?.evening || []),
    ...(intent.activityPreferences?.morning || []),
    ...(intent.activityPreferences?.afternoon || []),
  ].map((t) => t.toLowerCase());

  // Night markets are not generic itinerary suggestions. They enter the pool
  // only when the traveller explicitly asks to visit one.
  const requestedNightMarket = mustVisitTerms.some((term) => term.includes("chợ đêm") || term.includes("cho dem"));
  if (!requestedNightMarket) {
    attractions = attractions.filter((place) => {
      const searchable = textOf(place);
      return !searchable.includes("chợ đêm") && !searchable.includes("cho dem");
    });
  }

  if (mustVisitTerms.length > 0) {
    const matchedAttractions = attractions.filter((p) =>
      mustVisitTerms.some((term) => textOf(p).includes(term))
    );
    const unmatchedAttractions = attractions.filter((p) => !matchedAttractions.includes(p));
    attractions = [...matchedAttractions, ...shuffle(unmatchedAttractions)];
  } else {
    attractions = shuffle(attractions);
  }

  const cafeAndSnacks = shuffle(restaurants.filter((p) => isCafeOrSnackPlace(p)));
  let mainDining = restaurants.filter((p) => !isCafeOrSnackPlace(p));

  // Đẩy exact match món ăn lên đầu
  const allPrefs = [
    ...intent.mealPreferences.breakfast,
    ...intent.mealPreferences.lunch,
    ...intent.mealPreferences.dinner,
    ...intent.mealPreferences.general,
  ].map((p) => p.toLowerCase());

  if (allPrefs.length > 0) {
    const matched = mainDining.filter((p) =>
      allPrefs.some((pref) => textOf(p).includes(pref))
    );
    const unmatched = mainDining.filter((p) => !matched.includes(p));
    mainDining = [...shuffle(matched), ...shuffle(unmatched)];
  } else {
    mainDining = shuffle(mainDining);
  }

  const d = Math.max(1, intent.days);
  return {
    hotels: hotels.slice(0, Math.min(4, hotels.length)),
    mainDining: mainDining.slice(0, Math.min(8 * d, mainDining.length)),
    cafeAndSnacks: cafeAndSnacks.slice(0, Math.min(6 * d, cafeAndSnacks.length)),
    attractions: attractions.slice(0, Math.min(8 * d, attractions.length)),
  };
}

export function buildDayTemplates(intent: ExtractedIntent): DayTemplate[] {
  // Only an explicit recurring evening request makes this slot required every
  // day. A named place is a one-off must-visit, not an instruction to repeat it.
  const eveningRequired = (intent.activityPreferences?.evening?.length ?? 0) > 0;

  return Array.from({ length: intent.days }, (_, i) => ({
    dayIndex: i + 1,
    slots: [
      { slot: "breakfast" as SlotType, time: "07:30 - 08:30", source: "cafeAndSnacks" as const, required: true },
      { slot: "morning_activity" as SlotType, time: "09:00 - 11:00", source: "attractions" as const, required: true },
      { slot: "lunch" as SlotType, time: "11:30 - 13:00", source: "mainDining" as const, required: true },
      { slot: "afternoon_activity" as SlotType, time: "14:00 - 16:00", source: "attractions" as const, required: true },
      { slot: "afternoon_snack" as SlotType, time: "16:00 - 17:00", source: "cafeAndSnacks" as const, required: false },
      { slot: "dinner" as SlotType, time: "18:00 - 19:30", source: "mainDining" as const, required: true },
      { slot: "evening_activity" as SlotType, time: "20:00 - 21:30", source: "attractions" as const, required: eveningRequired },
    ],
  }));
}
