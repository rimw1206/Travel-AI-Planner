/**
 * Candidate Pool — DB Retrieval & Template Builder
 *
 * Truy vấn database để xây dựng pool các địa điểm phù hợp.
 * Sắp xếp ưu tiên theo meal preferences.
 * Hỗ trợ Spatial Anchoring thông minh ("trung tâm", địa danh cụ thể).
 * Lọc sạch các địa điểm vi phạm Negative Constraints (VD: quán chay khi user dặn "không ăn chay").
 */

import { prisma } from "../../db/prismaClient";
import { Place } from "@prisma/client";
import { ExtractedIntent, PlacePool, DayTemplate, SlotType, textOf, shuffle } from "./types";
import { sortByProximity } from "./routeOptimizer";
import { RecommendationEngine, WeightOptions } from "../recommendationEngine";
import { isEmbeddingAvailable, generateEmbedding } from "../embeddingService";

/**
 * Tìm kiếm địa điểm tương đồng ngữ nghĩa bằng pgvector (Cosine Distance).
 * Trả về Map<placeId, similarityScore (0..1)>.
 */
export async function retrieveSemanticPlaces(
  city: string,
  queryText: string,
  limit: number = 30
): Promise<Map<string, number>> {
  if (!isEmbeddingAvailable() || !queryText.trim()) return new Map();
  try {
    const queryVec = await generateEmbedding(queryText);
    if (!queryVec || queryVec.length !== 768) return new Map();

    const vecStr = `[${queryVec.join(",")}]`;
    const rows = await prisma.$queryRawUnsafe<Array<{ id: string; similarity: number }>>(
      `SELECT id, (1 - ("embedding" <=> $1::vector)) AS similarity
       FROM "Place"
       WHERE city = $2 AND "embedding" IS NOT NULL
       ORDER BY "embedding" <=> $1::vector
       LIMIT $3;`,
      vecStr,
      city,
      limit
    );

    const simMap = new Map<string, number>();
    for (const r of rows) {
      simMap.set(r.id, Number(r.similarity));
    }
    return simMap;
  } catch (err: any) {
    // Nếu bảng chưa có cột vector hoặc lỗi -> fallback im lặng sang heuristic
    return new Map();
  }
}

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

/**
 * Tìm điểm neo địa lý thông minh (hỗ trợ "trung tâm", tên điểm tham quan cụ thể)
 */
export function resolveAnchorPlace(city: string, query: string, places: Place[]): Place | null {
  const normStr = (str: string) => str.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");
  const normQuery = normStr(query);

  // 1. Tìm trực tiếp theo tên / tags (đã chuẩn hóa không dấu)
  const direct = places.find((p) => normStr(textOf(p)).includes(normQuery) && p.latitude && p.longitude);
  if (direct) return direct;

  // 2. Nếu là yêu cầu "trung tâm" (center)
  if (normQuery.includes("trung tam") || normQuery.includes("center")) {
    const normCity = normStr(city);

    let centerKeywords: string[] = [];
    if (normCity.includes("da nang")) {
      centerKeywords = ["cau rong", "cho han", "bao tang cham", "hai chau", "song han"];
    } else if (normCity.includes("da lat")) {
      centerKeywords = ["cho dem da lat", "ho xuan huong", "lam vien", "khu hoa binh", "cho da lat"];
    } else if (normCity.includes("hoi an")) {
      centerKeywords = ["pho co hoi an", "chua cau", "song hoai", "tran phu"];
    } else if (normCity.includes("hue")) {
      centerKeywords = ["dai noi", "cau trang tien", "cho dong ba", "le loi"];
    } else if (normCity.includes("nha trang")) {
      centerKeywords = ["quang truong 2/4", "thap tram huong", "cho dam", "tran phu"];
    } else if (normCity.includes("ha noi")) {
      centerKeywords = ["ho guom", "pho co", "hoan kiem", "nha hat lon", "trang tien"];
    } else if (normCity.includes("sai gon") || normCity.includes("ho chi minh") || normCity.includes("hcm")) {
      centerKeywords = ["cho ben thanh", "pho di bo nguyen hue", "nha tho duc ba", "quan 1"];
    } else if (normCity.includes("vung tau")) {
      centerKeywords = ["bai sau", "bai truoc", "hai dang", "quang truong cot co"];
    } else if (normCity.includes("phu quoc")) {
      centerKeywords = ["cho dem phu quoc", "duong dong", "dinh cau"];
    } else if (normCity.includes("can tho")) {
      centerKeywords = ["ben ninh kieu", "cho dem ninh kieu", "cho noi cai rang"];
    } else if (normCity.includes("ninh binh")) {
      centerKeywords = ["trang an", "pho co hoa lu", "ho ky lan", "tam coc", "ninh binh"];
    } else if (normCity.includes("quy nhon")) {
      centerKeywords = ["quang truong nguyen tat thanh", "bien quy nhon", "cho dam"];
    } else if (normCity.includes("sa pa") || normCity.includes("sapa")) {
      centerKeywords = ["nha tho da", "quang truong sa pa", "cho dem sa pa", "ho sa pa"];
    } else if (normCity.includes("ha long") || normCity.includes("quang ninh")) {
      centerKeywords = ["bai chay", "cho dem ha long", "cau bai chay", "quang truong 30/10"];
    } else if (normCity.includes("phan thiet") || normCity.includes("mui ne")) {
      centerKeywords = ["cho phan thiet", "ham tien", "doi cat bay"];
    } else {
      centerKeywords = ["cho trung tam", "cho dem", "cho", "quang truong", "trung tam", "nha tho"];
    }

    // Duyệt qua các từ khóa đặc trưng của trung tâm thành phố
    for (const kw of centerKeywords) {
      const p = places.find((pl) => normStr(textOf(pl)).includes(kw) && pl.latitude && pl.longitude);
      if (p) return p;
    }

    // 3. Fallback: Nếu không khớp từ khóa cụ thể, chọn địa điểm gần trọng tâm (centroid) du lịch nhất
    const validCoords = places.filter((p) => p.latitude && p.longitude && p.category !== "HOTEL");
    if (validCoords.length > 0) {
      const avgLat = validCoords.reduce((sum, p) => sum + (p.latitude || 0), 0) / validCoords.length;
      const avgLng = validCoords.reduce((sum, p) => sum + (p.longitude || 0), 0) / validCoords.length;

      // Tìm địa điểm gần tâm tọa độ du lịch nhất
      let closestPlace: Place | null = null;
      let minDistance = Infinity;
      for (const p of validCoords) {
        const d = Math.hypot((p.latitude || 0) - avgLat, (p.longitude || 0) - avgLng);
        if (d < minDistance) {
          minDistance = d;
          closestPlace = p;
        }
      }
      if (closestPlace) return closestPlace;
    }
  }

  return null;
}

export async function buildPlacePool(
  intent: ExtractedIntent,
  weights?: Partial<WeightOptions>
): Promise<PlacePool> {
  const allPlaces = await prisma.place.findMany({ where: { city: intent.city } });

  let hotels = allPlaces.filter((p) => p.category === "HOTEL");
  let attractions = allPlaces.filter((p) => p.category === "ATTRACTION" || p.category === "ACTIVITY");
  let restaurants = allPlaces.filter((p) => p.category === "RESTAURANT");

  // Never substitute accommodation from the trip city when the traveller
  // explicitly requested a hotel in another city.
  if (
    intent.spatialConstraints?.accommodationLocation &&
    intent.spatialConstraints.accommodationLocation.toLowerCase() !== intent.city.toLowerCase()
  ) {
    hotels = [];
  }

  // ============================================================
  // 1. Spatial Anchoring cho Khách sạn (VD: gần "chợ đêm", "trung tâm")
  // ============================================================
  const hotelNearQuery = intent.spatialConstraints?.hotelNear?.toLowerCase();
  if (hotelNearQuery) {
    const anchorPlace = resolveAnchorPlace(intent.city, hotelNearQuery, allPlaces);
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
  // 2. Lọc sạch Negative Constraints (VD: cấm quán chay nếu dặn "không ăn chay")
  // ============================================================
  if (intent.negativePreferences && intent.negativePreferences.length > 0) {
    const negs = intent.negativePreferences.map((n) => n.toLowerCase());
    const isBanned = (p: Place) => {
      const pText = textOf(p);
      return negs.some((neg) => pText.includes(neg));
    };

    restaurants = restaurants.filter((p) => !isBanned(p));
    attractions = attractions.filter((p) => !isBanned(p));
    hotels = hotels.filter((p) => !isBanned(p));
  }

  // ============================================================
  // 3. Ưu tiên Must-Visit Places, Sở thích (Interests) và Slot-Specific Activities
  // ============================================================
  const activityTerms = [
    ...(intent.mustVisitPlaces || []),
    ...(intent.activityPreferences?.evening || []),
    ...(intent.activityPreferences?.morning || []),
    ...(intent.activityPreferences?.afternoon || []),
    ...(intent.activityPreferences?.general || []),
    ...(intent.interests || []),
  ].map((t) => t.toLowerCase());

  // Night markets are not generic itinerary suggestions. They enter the pool
  // only when the traveller explicitly asks to visit one.
  const requestedNightMarket = activityTerms.some((term) => term.includes("chợ đêm") || term.includes("cho dem"));
  if (!requestedNightMarket) {
    attractions = attractions.filter((place) => {
      const searchable = textOf(place);
      return !searchable.includes("chợ đêm") && !searchable.includes("cho dem");
    });
  }

  // Khớp sở thích hoạt động & thiên nhiên / văn hóa
  const matchesActivityInterest = (p: Place) => {
    const pText = textOf(p).toLowerCase();
    return activityTerms.some((term) => {
      if (pText.includes(term)) return true;
      if (term.includes("thien nhien") || term.includes("thiên nhiên")) {
        return (
          pText.includes("thác") ||
          pText.includes("rừng") ||
          pText.includes("đồi") ||
          pText.includes("hồ") ||
          pText.includes("thung lũng") ||
          pText.includes("vườn") ||
          pText.includes("nature") ||
          pText.includes("săn mây") ||
          p.tags.some((t) => ["nature", "outdoor", "lake", "waterfall", "park", "garden"].includes(t.toLowerCase()))
        );
      }
      if (term.includes("van hoa") || term.includes("văn hóa")) {
        return (
          pText.includes("bảo tàng") ||
          pText.includes("dinh") ||
          pText.includes("nhà thờ") ||
          pText.includes("chùa") ||
          pText.includes("cổ") ||
          p.tags.some((t) => ["history", "culture", "heritage", "architecture"].includes(t.toLowerCase()))
        );
      }
      if (term.includes("check-in") || term.includes("chụp ảnh")) {
        return (
          pText.includes("check-in") ||
          pText.includes("view") ||
          pText.includes("quảng trường") ||
          p.tags.some((t) => ["photo", "view", "landmark"].includes(t.toLowerCase()))
        );
      }
      return false;
    });
  };

  if (activityTerms.length > 0) {
    const matchedAttractions = attractions.filter(matchesActivityInterest);
    const unmatchedAttractions = attractions.filter((p) => !matchesActivityInterest(p));
    attractions = [...shuffle(matchedAttractions), ...shuffle(unmatchedAttractions)];
  } else {
    attractions = shuffle(attractions);
  }

  let cafeAndSnacks = restaurants.filter((p) => isCafeOrSnackPlace(p));
  let mainDining = restaurants.filter((p) => !isCafeOrSnackPlace(p));

  // Ưu tiên cà phê ngắm cảnh/chill nếu khách thích cà phê
  const cafePrefs = [
    ...intent.mealPreferences.breakfast,
    ...intent.mealPreferences.general,
    ...(intent.interests.filter((i) => i.includes("cà phê") || i.includes("cafe") || i.includes("chill"))),
  ].map((p) => p.toLowerCase());

  if (cafePrefs.length > 0) {
    const matchedCafes = cafeAndSnacks.filter((p) =>
      cafePrefs.some((pref) => textOf(p).toLowerCase().includes(pref)) ||
      p.tags.some((t) => ["cafe", "coffee", "view", "chill"].includes(t.toLowerCase()))
    );
    const unmatchedCafes = cafeAndSnacks.filter((p) => !matchedCafes.includes(p));
    cafeAndSnacks = [...shuffle(matchedCafes), ...shuffle(unmatchedCafes)];
  } else {
    cafeAndSnacks = shuffle(cafeAndSnacks);
  }

  // Đẩy exact match món ăn lên đầu
  const allPrefs = [
    ...intent.mealPreferences.breakfast,
    ...intent.mealPreferences.lunch,
    ...intent.mealPreferences.dinner,
    ...intent.mealPreferences.general,
    ...(intent.interests.filter((i) => i.includes("ẩm thực") || i.includes("ăn"))),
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

  // ============================================================
  // 4. pgvector Semantic Search Boosting (Tăng cường ngữ nghĩa)
  // ============================================================
  const querySemantic = [
    ...(intent.interests || []),
    intent.vibe && intent.vibe !== "tổng hợp" ? intent.vibe : "",
    ...(intent.activityPreferences?.general || []),
    ...(intent.mealPreferences?.general || []),
  ].filter(Boolean).join(", ");

  if (querySemantic) {
    const semanticScores = await retrieveSemanticPlaces(intent.city, querySemantic, 40);
    if (semanticScores.size > 0) {
      console.log(`   🧠 [pgvector] Tìm thấy ${semanticScores.size} địa điểm khớp ngữ nghĩa cao cho: "${querySemantic}"`);
      const boostBySemantic = (list: Place[]) =>
        [...list].sort((a, b) => {
          const scoreA = semanticScores.get(a.id) || 0;
          const scoreB = semanticScores.get(b.id) || 0;
          return scoreB - scoreA;
        });

      attractions = boostBySemantic(attractions);
      mainDining = boostBySemantic(mainDining);
      cafeAndSnacks = boostBySemantic(cafeAndSnacks);
    }
  }

  // Nếu có bộ trọng số cá nhân (hoặc hệ thống), sắp xếp các địa điểm có điểm số cao hơn lên trước
  if (weights) {
    attractions = [...attractions].sort((a, b) => {
      const scoreA = RecommendationEngine.scorePlace(a, weights).score;
      const scoreB = RecommendationEngine.scorePlace(b, weights).score;
      return scoreB - scoreA;
    });
    mainDining = [...mainDining].sort((a, b) => {
      const scoreA = RecommendationEngine.scorePlace(a, weights).score;
      const scoreB = RecommendationEngine.scorePlace(b, weights).score;
      return scoreB - scoreA;
    });
  }

  // Điều chỉnh độ nhạy theo ngân sách
  if (intent.budget === "low") {
    // Ưu tiên các địa điểm bình dân, giá tốt
    mainDining.sort((a, b) => (a.avgPriceVnd || 80000) - (b.avgPriceVnd || 80000));
    cafeAndSnacks.sort((a, b) => (a.avgPriceVnd || 40000) - (b.avgPriceVnd || 40000));
    hotels.sort((a, b) => (a.avgPriceVnd || 300000) - (b.avgPriceVnd || 300000));
  } else if (intent.budget === "high") {
    // Ưu tiên các nhà hàng và khách sạn cao cấp
    mainDining.sort((a, b) => (b.avgPriceVnd || 150000) - (a.avgPriceVnd || 150000));
    hotels.sort((a, b) => (b.avgPriceVnd || 800000) - (a.avgPriceVnd || 800000));
  }

  const d = Math.max(1, intent.days);
  // Cung cấp đủ địa điểm phong phú cho mọi số ngày (1 đến 14 ngày), tránh thiếu quán ăn hoặc trùng lặp giữa các ngày
  const maxMain = Math.max(12, 3 * d + 6);
  const maxCafe = Math.max(10, 2 * d + 6);
  const maxAttr = Math.max(14, 4 * d + 6);

  return {
    hotels: hotels.slice(0, Math.min(4, hotels.length)),
    mainDining: mainDining.slice(0, Math.min(maxMain, mainDining.length)),
    cafeAndSnacks: cafeAndSnacks.slice(0, Math.min(maxCafe, cafeAndSnacks.length)),
    attractions: attractions.slice(0, Math.min(maxAttr, attractions.length)),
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
