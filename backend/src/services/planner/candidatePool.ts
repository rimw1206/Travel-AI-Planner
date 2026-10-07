/**
 * Candidate Pool — DB Retrieval & Template Builder
 *
 * Truy vấn database để xây dựng pool các địa điểm phù hợp.
 * Sắp xếp ưu tiên theo meal preferences.
 */

import { prisma } from "../../db/prismaClient";
import { Place } from "@prisma/client";
import { ExtractedIntent, PlacePool, DayTemplate, SlotType, textOf, shuffle } from "./types";

const CAFE_SNACK_TAGS = new Set([
  "coffee", "cafe", "dessert", "snack", "pastry", "sweet", "drinks",
]);

export async function buildPlacePool(intent: ExtractedIntent): Promise<PlacePool> {
  const allPlaces = await prisma.place.findMany({ where: { city: intent.city } });

  const hotels = shuffle(allPlaces.filter((p) => p.category === "HOTEL"));
  const attractions = shuffle(
    allPlaces.filter((p) => p.category === "ATTRACTION" || p.category === "ACTIVITY")
  );
  const restaurants = allPlaces.filter((p) => p.category === "RESTAURANT");
  const cafeAndSnacks = shuffle(
    restaurants.filter((p) => p.tags.some((t) => CAFE_SNACK_TAGS.has(t)))
  );

  let mainDining = restaurants.filter(
    (p) => !p.tags.some((t) => CAFE_SNACK_TAGS.has(t))
  );

  // Đẩy exact match lên đầu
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
    hotels: hotels.slice(0, Math.min(2, hotels.length)),
    mainDining: mainDining.slice(0, Math.min(8 * d, mainDining.length)),
    cafeAndSnacks: cafeAndSnacks.slice(0, Math.min(6 * d, cafeAndSnacks.length)),
    attractions: attractions.slice(0, Math.min(8 * d, attractions.length)),
  };
}

export function buildDayTemplates(days: number): DayTemplate[] {
  return Array.from({ length: days }, (_, i) => ({
    dayIndex: i + 1,
    slots: [
      { slot: "breakfast" as SlotType, time: "07:30 - 08:30", source: "cafeAndSnacks" as const, required: true },
      { slot: "morning_activity" as SlotType, time: "09:00 - 11:00", source: "attractions" as const, required: true },
      { slot: "lunch" as SlotType, time: "11:30 - 13:00", source: "mainDining" as const, required: true },
      { slot: "afternoon_activity" as SlotType, time: "14:00 - 16:00", source: "attractions" as const, required: true },
      { slot: "afternoon_snack" as SlotType, time: "16:00 - 17:00", source: "cafeAndSnacks" as const, required: false },
      { slot: "dinner" as SlotType, time: "18:00 - 19:30", source: "mainDining" as const, required: true },
      { slot: "evening_activity" as SlotType, time: "20:00 - 21:30", source: "attractions" as const, required: false },
    ],
  }));
}
