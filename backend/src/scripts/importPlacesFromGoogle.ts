import { prisma } from "../db/prismaClient";
import { env } from "../config/env";
import type { PlaceCategory } from "@prisma/client";

// Chạy: npm run import:google -- "<từ khóa>" "<thành phố>" <CATEGORY>
// Dùng Google Places API (Legacy Text Search) — CHỈ lấy field rẻ, KHÔNG lấy
// `priceRange` (thuộc SKU Enterprise, ~$35-40/1000 request — xem mục 2 trong
// docs/architecture.md).

interface LegacyTextSearchResult {
  place_id: string;
  name: string;
  formatted_address?: string;
  geometry?: { location: { lat: number; lng: number } };
  price_level?: number;
  rating?: number;
}

async function searchPlaces(query: string): Promise<LegacyTextSearchResult[]> {
  const url = new URL("https://maps.googleapis.com/maps/api/place/textsearch/json");
  url.searchParams.set("query", query);
  url.searchParams.set("key", env.googlePlacesApiKey);

  const res = await fetch(url.toString());
  const data = (await res.json()) as { results: LegacyTextSearchResult[] };
  return data.results ?? [];
}

async function main() {
  const [keyword, city, category] = process.argv.slice(2) as [string, string, PlaceCategory];
  if (!keyword || !city || !category) {
    console.error('Cách dùng: npm run import:google -- "<từ khóa>" "<thành phố>" <CATEGORY>');
    process.exit(1);
  }
  if (!env.googlePlacesApiKey) {
    console.error("Thiếu GOOGLE_PLACES_API_KEY trong .env");
    process.exit(1);
  }

  const results = await searchPlaces(`${keyword} ${city}`);

  let count = 0;
  for (const r of results) {
    await prisma.place.upsert({
      where: { googlePlaceId: r.place_id },
      update: {},
      create: {
        name: r.name,
        category,
        city,
        address: r.formatted_address,
        latitude: r.geometry?.location.lat,
        longitude: r.geometry?.location.lng,
        priceLevel: r.price_level ?? null,
        rating: r.rating ?? null,
        googlePlaceId: r.place_id,
      },
    });
    count += 1;
  }

  console.log(`Đã import ${count} địa điểm từ Google Places cho "${keyword} ${city}"`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
