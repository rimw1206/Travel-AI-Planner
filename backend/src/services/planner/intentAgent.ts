/**
 * Agent 1 — Intent Extraction
 *
 * Trích xuất structured intent từ câu nói tự nhiên của user.
 * Phân biệt rõ: slot-specific requirements vs general preferences.
 * Không hallucinate vibe hay meal preferences.
 */

import { callLLMForJSON } from "../llmService";
import { ExtractedIntent } from "./types";

export const CITY_ALIASES: Array<{ canonical: string; aliases: string[] }> = [
  { canonical: "Đà Lạt", aliases: ["da lat", "đà lạt"] },
  { canonical: "Đà Nẵng", aliases: ["da nang", "đà nẵng"] },
  { canonical: "Nha Trang", aliases: ["nha trang"] },
  { canonical: "Huế", aliases: ["hue", "huế"] },
  { canonical: "Hội An", aliases: ["hoi an", "hội an"] },
  { canonical: "Hà Nội", aliases: ["ha noi", "hà nội"] },
  { canonical: "TP. Hồ Chí Minh", aliases: ["tp ho chi minh", "ho chi minh", "tp hcm", "tphcm", "sai gon", "sài gòn"] },
  { canonical: "Phú Quốc", aliases: ["phu quoc", "phú quốc", "dao ngoc", "đảo ngọc"] },
  { canonical: "Sa Pa", aliases: ["sa pa", "sapa"] },
  { canonical: "Ninh Bình", aliases: ["ninh binh", "ninh bình", "trang an", "tràng an"] },
  { canonical: "Quy Nhơn", aliases: ["quy nhon", "quy nhơn"] },
  { canonical: "Vũng Tàu", aliases: ["vung tau", "vũng tàu"] },
  { canonical: "Hạ Long", aliases: ["ha long", "hạ long", "quang ninh", "quảng ninh"] },
  { canonical: "Cần Thơ", aliases: ["can tho", "cần thơ"] },
];

export const KNOWN_OTHER_DESTINATIONS: Array<{ canonical: string; aliases: string[] }> = [
  { canonical: "Quy Nhơn", aliases: ["quy nhon", "quy nhơn", "binh dinh", "bình định"] },
  { canonical: "Phú Quốc", aliases: ["phu quoc", "phú quốc", "kien giang", "kiên giang"] },
  { canonical: "Vũng Tàu", aliases: ["vung tau", "vũng tàu", "ba ria", "bà rịa"] },
  { canonical: "Sa Pa", aliases: ["sa pa", "sapa", "lao cai", "lào cai"] },
  { canonical: "Hạ Long", aliases: ["ha long", "hạ long", "quang ninh", "quảng ninh"] },
  { canonical: "Ninh Bình", aliases: ["ninh binh", "ninh bình", "trang an", "tràng an"] },
  { canonical: "Cần Thơ", aliases: ["can tho", "cần thơ"] },
  { canonical: "Phan Thiết", aliases: ["phan thiet", "phan thiết", "mui ne", "mũi né", "binh thuan", "bình thuận"] },
  { canonical: "Hải Phòng", aliases: ["hai phong", "hải phòng", "cat ba", "cát bà"] },
  { canonical: "Buôn Ma Thuột", aliases: ["buon ma thuot", "buôn ma thuột", "dak lak", "đắk lắk"] },
  { canonical: "Tuy Hòa", aliases: ["tuy hoa", "tuy hòa", "phu yen", "phú yên"] },
  { canonical: "Đồng Hới", aliases: ["dong hoi", "đồng hới", "quang binh", "quảng bình", "phong nha"] },
  { canonical: "Côn Đảo", aliases: ["con dao", "côn đảo"] },
  { canonical: "Bảo Lộc", aliases: ["bao loc", "bảo lộc"] },
  { canonical: "Hà Giang", aliases: ["ha giang", "hà giang", "dong van", "đồng văn"] },
  { canonical: "Cao Bằng", aliases: ["cao bang", "cao bằng", "ban gioc", "bản giốc"] },
  { canonical: "Mộc Châu", aliases: ["moc chau", "mộc châu", "son la", "sơn la"] },
  { canonical: "An Giang", aliases: ["an giang", "chau doc", "châu đốc"] },
  { canonical: "Tây Ninh", aliases: ["tay ninh", "tây ninh"] },
  { canonical: "Bến Tre", aliases: ["ben tre", "bến tre"] },
  { canonical: "Đà Bắc", aliases: ["da bac", "đà bắc", "hoa binh", "hòa bình"] },
  { canonical: "Bangkok", aliases: ["bangkok", "băng cốc"] },
  { canonical: "Singapore", aliases: ["singapore", "sing"] },
  { canonical: "Tokyo", aliases: ["tokyo"] },
  { canonical: "Seoul", aliases: ["seoul"] },
  { canonical: "Paris", aliases: ["paris"] },
  { canonical: "Bali", aliases: ["bali"] },
];

function normalized(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/đ/g, "d")
    .trim();
}

function containsKeyword(text: string, keyword: string): boolean {
  const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`\\b${escaped}\\b`, "i").test(text);
}

/** A city stated by the traveller always wins over an LLM default. */
export function cityFromMessage(message: string): string | null {
  const text = normalized(message);
  const explicitTravelContext = [
    "du lich",
    "di",
    "den",
    "ve",
    "nghi",
    "luu tru",
    "khach san",
    "hotel",
    "stay",
    "trip",
    "travel",
    "tham quan",
    "tham",
    "dat phong",
    "phuot",
    "kham pha",
    "tour",
    "lich trinh",
    "ke hoach",
    "goi y",
  ].map(normalized);

  const specificFoodDrinkCitySuffix = /\b(?:ca phe|bun|mi|banh|ga|lau|nuong|chao|che|tra|xoi|com|sushi|pho|nem|oc|bun cha|mi quang)\b/i;

  for (const city of CITY_ALIASES) {
    const matchesAlias = city.aliases.some((alias) => {
      const normalizedAlias = normalized(alias);
      if (specificFoodDrinkCitySuffix.test(text) && text.includes(normalizedAlias)) {
        const beforeCity = text.slice(0, text.indexOf(normalizedAlias));
        const afterCity = text.slice(text.indexOf(normalizedAlias) + normalizedAlias.length);
        const cityUsedAsDishOrigin =
          specificFoodDrinkCitySuffix.test(beforeCity) &&
          !/(?:\s(?:o|tai|gan|near|at)\s)/.test(`${beforeCity.slice(-20)} ${normalizedAlias} ${afterCity.slice(0, 20)}`);
        if (cityUsedAsDishOrigin) return false;
      }

      const hasTravelContext = explicitTravelContext.some((ctx) =>
        text.includes(ctx) && text.includes(normalizedAlias)
      );

      const hasExplicitCityClue = new RegExp(`(?:${explicitTravelContext.join("|")})[\\s\\S]{0,25}${normalizedAlias}\\b|${normalizedAlias}[\\s\\S]{0,25}(?:${explicitTravelContext.join("|")})`).test(text);

      return hasTravelContext || hasExplicitCityClue;
    });

    if (matchesAlias) return city.canonical;
  }

  return null;
}

/**
 * Nhận diện ứng viên thành phố / điểm đến (kể cả thành phố chưa có dữ liệu trong DB).
 * Giúp phân biệt rõ: Người dùng chưa nhập thành phố (MISSING_CITY) vs đã nhập nhưng hệ thống chưa có dữ liệu (UNSUPPORTED_CITY).
 */
export function detectAnyCityCandidate(message: string): string | null {
  // 1. Kiểm tra các thành phố chính
  const supported = cityFromMessage(message);
  if (supported) return supported;

  const text = normalized(message);

  // 2. Kiểm tra các điểm đến phổ biến khác
  for (const item of KNOWN_OTHER_DESTINATIONS) {
    for (const alias of item.aliases) {
      const normAlias = normalized(alias);
      if (text.includes(normAlias)) {
        return item.canonical;
      }
    }
  }

  // 3. Regex bóc tách địa danh sau động từ du lịch / di chuyển
  // VD: "đi Quy Nhơn", "du lịch Sapa", "đến Cần Thơ", "khám phá Paris"
  const travelPattern = /(?:du lich|du lịch|di|đi|den|đến|ve|về|kham pha|khám phá|o|ở|tai|tại)\s+([a-zA-ZÀ-Ỹà-ỹ0-9\s]{2,20}?)(?=\s+(?:\d+\s*(?:ngay|ngày|dem|đêm|n\b)|trong|vao|vào|cung|cùng|voi|với|tam|tầm|khoang|khoảng|$))/i;
  const match = message.match(travelPattern);
  if (match && match[1]) {
    const candidate = match[1].trim();
    const candidateNorm = normalized(candidate);
    const stopWords = [
      "choi", "chơi", "nghi", "nghỉ", "tour", "bui", "bụi",
      "bien", "biển", "nui", "núi", "dao", "đảo",
      "khach san", "khách sạn", "homestay", "resort",
      "ban be", "bạn bè", "nguoi yeu", "người yêu", "gia dinh", "gia đình",
      "du lich", "du lịch", "phuot", "phượt", "tham quan",
      "nghi duong", "nghỉ dưỡng", "cong tac", "công tác", "xa", "ngay", "ngày"
    ];
    if (candidate.length >= 2 && !stopWords.includes(candidateNorm)) {
      return candidate.charAt(0).toUpperCase() + candidate.slice(1);
    }
  }

  return null;
}

function hotelCityFromMessage(message: string): string | null {
  const text = normalized(message);
  const hotelKeywords = [
    "khach san",
    "hotel",
    "luu tru",
    "thue",
    "cho thue",
    "dat phong",
    "resort",
  ].map(normalized);

  const cityAliases = CITY_ALIASES.flatMap((city) => city.aliases.map((alias) => ({ canonical: city.canonical, alias: normalized(alias) })));
  const locativePattern = /(?:o|tai|tại|gan|gần|near)\s+([a-z0-9\s]+)/gi;

  for (const match of text.matchAll(locativePattern)) {
    const cityName = (match[1] || "").trim();
    const city = cityAliases.find((entry) => normalized(entry.alias) === normalized(cityName));
    if (!city) continue;

    const start = Math.max(0, (match.index ?? 0) - 80);
    const end = Math.min(text.length, (match.index ?? 0) + cityName.length + 120);
    const window = text.slice(start, end);
    const hasHotelContext = hotelKeywords.some((keyword) => containsKeyword(window, keyword));
    if (hasHotelContext) return city.canonical;
  }

  return null;
}

function diningCityFromMessage(message: string): string | null {
  const text = normalized(message);
  const diningKeywords = [
    "an",
    "uong",
    "ca phe",
    "cafe",
    "restaurant",
    "quan an",
    "quan nuoc",
    "nha hang",
    "do uong",
    "coffee",
    "tea",
    "drink",
    "food",
    "bun",
    "mi",
    "banh",
    "ga",
    "lau",
    "nem",
    "tra",
    "che",
    "nuong",
    "nuong",
    "nướng",
  ].map(normalized);

  const cityAliases = CITY_ALIASES.flatMap((city) => city.aliases.map((alias) => ({ canonical: city.canonical, alias: normalized(alias) })));
  const locativePattern = /(?:o|tai|tại|gan|gần|near)\s+([a-z0-9\s]+)/gi;

  for (const match of text.matchAll(locativePattern)) {
    const cityName = (match[1] || "").trim();
    const city = cityAliases.find((entry) => normalized(entry.alias) === normalized(cityName));
    if (!city) continue;

    const start = Math.max(0, (match.index ?? 0) - 120);
    const end = Math.min(text.length, (match.index ?? 0) + cityName.length + 200);
    const window = text.slice(start, end);
    const hasDiningContext = diningKeywords.some((keyword) => containsKeyword(window, keyword));
    if (hasDiningContext) return city.canonical;
  }

  return null;
}

function mentionsNightMarket(text: string): boolean {
  return /ch[ợo]\s*đ[êe]m|cho\s*dem/i.test(text);
}

function asksForHotelNearNightMarket(text: string): boolean {
  const value = normalized(text);
  return /(?:khach san|hotel|luu tru)[\s\S]{0,60}(?:gan|near)[\s\S]{0,60}cho dem/.test(value);
}

/** "Near the night market" is a hotel constraint, not an evening activity. */
function explicitlyRequestsNightMarketVisit(text: string): boolean {
  const value = normalized(text);
  return /(?:di|ghe|tham quan|dao|choi)[\s\S]{0,24}cho dem|cho dem[\s\S]{0,24}(?:toi|dem|ca 2 ngay|moi toi)/.test(value);
}

function asksToRepeatNightMarketEveryEvening(text: string): boolean {
  const value = normalized(text);
  return /(?:ca\s*\d*\s*ngay|moi\s*toi|tat ca\s*cac\s*toi|lien tuc)[\s\S]{0,32}cho dem|cho dem[\s\S]{0,32}(?:ca\s*\d*\s*ngay|moi\s*toi|tat ca\s*cac\s*toi|lien tuc)/.test(value);
}

export async function extractIntent(message: string): Promise<ExtractedIntent> {
  const prompt = `Trích xuất JSON intent du lịch từ câu nói của người dùng. CHỈ lấy thông tin CÓ THẬT TRONG CÂU.

QUY TẮC BÓC TÁCH:
1. interests (SỞ THÍCH TRỌNG TÂM - CỰC KỲ QUAN TRỌNG):
   - Bắt buộc trích xuất mọi sở thích cá nhân, gu du lịch hoặc hoạt động mong muốn:
     + "thích cà phê và thiên nhiên" -> interests: ["cà phê", "thiên nhiên"].
     + "thích ẩm thực, ăn vặt" -> interests: ["ẩm thực", "ăn vặt"].
     + "thích check-in, chụp ảnh" -> interests: ["check-in"].
     + "thích văn hóa, lịch sử" -> interests: ["văn hóa", "lịch sử"].
     + "thích chill, yên bình" -> interests: ["chill"].
   - Nếu có nhắc đến cà phê, ăn uống chung -> đưa vào interests VÀ mealPreferences.general.
   - Nếu có nhắc đến thiên nhiên, ngắm cảnh -> đưa vào interests VÀ activityPreferences.general.

2. vibe (Phong cách chuyến đi):
   - Tự động suy luận vibe phù hợp từ interests:
     + Thích cà phê & thiên nhiên -> vibe: "cà phê & thiên nhiên"
     + Thích cà phê/chill -> vibe: "chill & cà phê"
     + Thích thiên nhiên/đồi núi -> vibe: "thiên nhiên & khám phá"
     + Thích ẩm thực -> vibe: "ẩm thực trải nghiệm"
     + Thích văn hóa/lịch sử -> vibe: "văn hóa & lịch sử"
     + Thích check-in -> vibe: "check-in & chụp ảnh"
     + Mặc định: "tổng hợp"

3. mealPreferences:
   - User nói "ăn lẩu nướng TỐI" → dinner: ["lẩu", "nướng"]. Bữa khác để [].
   - User nói "trưa ăn cơm niêu" → lunch: ["cơm niêu"].
   - User nói "sáng ăn bánh mì xíu mại" → breakfast: ["bánh mì xíu mại"].
   - User nói "thích ăn vặt", "thích cà phê", "thích ẩm thực" (không chỉ định bữa) → general: ["ăn vặt", "cà phê"].

4. activityPreferences (Hoạt động theo khung giờ cụ thể hoặc chung):
   - evening: ["chợ đêm"] (khi nói "tối đi chợ đêm").
   - morning: ["săn mây"] (khi nói "sáng sớm săn mây").
   - afternoon: ["ngắm hoàng hôn"] (khi nói "chiều ngắm hoàng hôn").
   - general: ["thiên nhiên", "cà phê ngắm cảnh"] (sở thích hoạt động chung).

5. mustVisitPlaces (Địa điểm chỉ đích danh):
   - Bất kỳ địa điểm cụ thể nào được user nêu tên: "chợ đêm", "Langbiang", "Dinh Bảo Đại", "Vườn hoa Đà Lạt"...

6. spatialConstraints (Ràng buộc vị trí / Neo địa lý):
   - "tìm khách sạn gần chợ đêm" / "khách sạn trung tâm" → hotelNear: "chợ đêm".
   - "ăn trưa gần hồ xuân hương" → diningNear: "hồ xuân hương".
   - CHỈ tạo diningLocation khi có giới từ vị trí: "uống cà phê trứng ở Hà Nội" → diningLocation: "Hà Nội".

7. people: Số người (nếu "2 người" -> 2, "4 đứa" -> 4, "1 mình" -> 1).
8. negativePreferences & dietaryRestrictions: Cấm kỵ (VD: "không ăn chay", "dị ứng hải sản").

Câu: "${message}"

{
  "city": "tên thành phố (mặc định Đà Lạt)",
  "days": 1,
  "people": 1,
  "budget": "low|medium|high",
  "interests": [],
  "mustVisitPlaces": [],
  "dietaryRestrictions": [],
  "negativePreferences": [],
  "mealPreferences": { "breakfast": [], "lunch": [], "dinner": [], "general": [] },
  "activityPreferences": { "morning": [], "afternoon": [], "evening": [], "general": [] },
  "spatialConstraints": { "hotelNear": null, "accommodationLocation": null, "diningLocation": null, "diningNear": null, "activityNear": null },
  "vibe": "tổng hợp"
}`;

  let raw: any = {};
  try {
    raw = await callLLMForJSON(prompt, { maxTokens: 1200, temperature: 0.1 });
  } catch (e: any) {
    console.error(`❌ [IntentAgent] LLM không phản hồi (${e?.message}) → Dùng smart fallback`);
  }

  // Heuristic rule-based fallback nếu LLM không phản hồi / offline
  if (!raw || Object.keys(raw).length === 0) {
    const lower = message.toLowerCase();

    // Phát hiện số ngày (VD: "2 ngày", "1-2 ngày")
    let days = 1;
    const dayMatch = lower.match(/(\d+)\s*(?:ngày|ngay|n)/);
    if (dayMatch) {
      days = parseInt(dayMatch[1], 10);
    } else if (lower.includes("1-2 ngày") || lower.includes("1 - 2 ngày") || lower.includes("1 đến 2 ngày")) {
      days = 2;
    }

    // Phát hiện số người (VD: "4 đứa", "2 người")
    let people = 2;
    const peopleMatch = lower.match(/(\d+)\s*(?:người|nguoi|đứa|dua|bạn|ban|pax)/);
    if (peopleMatch) people = parseInt(peopleMatch[1], 10);

    // Phát hiện điểm chỉ định & neo địa lý
    const mustVisit: string[] = [];
    const eveningActs: string[] = [];
    let hotelNear: string | null = null;
    if (lower.includes("trung tam") || lower.includes("trung tâm")) {
      hotelNear = "trung tâm";
    } else if (lower.includes("pho co") || lower.includes("phố cổ")) {
      hotelNear = "phố cổ";
    } else if (mentionsNightMarket(message)) {
      if (asksForHotelNearNightMarket(message)) hotelNear = "chợ đêm";
      if (explicitlyRequestsNightMarketVisit(message)) mustVisit.push("chợ đêm");
      if (asksToRepeatNightMarketEveryEvening(message)) eveningActs.push("chợ đêm");
    }

    // Phát hiện món ăn
    const dinners: string[] = [];
    if (lower.includes("lẩu") || lower.includes("lau")) dinners.push("lẩu");
    if (lower.includes("nướng") || lower.includes("nuong")) dinners.push("nướng");

    raw = {
      city: cityFromMessage(message) || "Đà Lạt",
      days,
      people,
      budget: lower.includes("sinh viên") || lower.includes("tiết kiệm") ? "low" : "medium",
      interests: [...mustVisit],
      mustVisitPlaces: mustVisit,
      mealPreferences: { breakfast: [], lunch: [], dinner: dinners, general: [] },
      activityPreferences: { morning: [], afternoon: [], evening: eveningActs, general: [] },
      spatialConstraints: { hotelNear, diningNear: null, activityNear: null },
      vibe: "tổng hợp",
    };
  }

  const parseArr = (val: any): string[] =>
    Array.isArray(val)
      ? val
          .filter((v: any) => typeof v === "string")
          .map((v: string) => v.trim())
          .filter((v: string) => v.length > 0)
      : [];

  const rawMeals =
    typeof raw.mealPreferences === "object" && raw.mealPreferences
      ? raw.mealPreferences
      : {};

  const rawActs =
    typeof raw.activityPreferences === "object" && raw.activityPreferences
      ? raw.activityPreferences
      : {};

  const rawSpatial =
    typeof raw.spatialConstraints === "object" && raw.spatialConstraints
      ? raw.spatialConstraints
      : {};

  // Normalize vibe — default to "tổng hợp" (neutral)
  const vibe = (typeof raw.vibe === "string" && raw.vibe ? raw.vibe : "tổng hợp")
    .trim()
    .toLowerCase();

  // Normalize interests: remove vibe duplicates
  let interests = parseArr(raw.interests);
  interests = interests.filter((i) => i.toLowerCase() !== vibe);

  const hotelNearNightMarket = asksForHotelNearNightMarket(message);
  const hotelCity = hotelCityFromMessage(message);
  const diningCity = diningCityFromMessage(message);
  const requestedEggCoffee = normalized(message).includes("ca phe trung");
  const requestedNightMarketVisit = explicitlyRequestsNightMarketVisit(message);
  const repeatNightMarketEveryEvening = asksToRepeatNightMarketEveryEvening(message);
  const isNightMarket = (value: string) => normalized(value).includes("cho dem");

  // Do not let an LLM turn a proximity phrase into a visit requirement. The
  // deterministic message parser is the authority for this ambiguous phrase.
  let mustVisitPlaces = parseArr(raw.mustVisitPlaces);
  let eveningPreferences = parseArr(rawActs.evening);
  const breakfastPreferences = parseArr(rawMeals.breakfast);
  const tripCityName = cityFromMessage(message) || (typeof raw.city === "string" && raw.city ? raw.city.trim() : "Đà Lạt");

  // Lọc sạch mustVisitPlaces: Tuyệt đối không để tên thành phố khác (như Hà Nội, Đà Nẵng) hoặc tên món ăn/thức uống bị nhầm thành điểm tham quan
  const otherCityNames = CITY_ALIASES.map((c) => normalized(c.canonical));
  mustVisitPlaces = mustVisitPlaces.filter((place) => {
    const pNorm = normalized(place);
    if (otherCityNames.some((c) => c === pNorm && c !== normalized(tripCityName))) {
      return false; // Bỏ các thành phố khác
    }
    if (
      pNorm.includes("ca phe") ||
      pNorm.includes("trung") ||
      pNorm.includes("bun") ||
      pNorm.includes("pho") ||
      pNorm.includes("nuong") ||
      pNorm.includes("lau") ||
      pNorm.includes("banh") ||
      pNorm.includes("an vat")
    ) {
      return false; // Bỏ các tên món ăn/đồ uống
    }
    return true;
  });

  if (requestedEggCoffee && !breakfastPreferences.some((preference) => normalized(preference).includes("ca phe trung"))) {
    // A named/specific drink must not be silently replaced by an unrelated cafe.
    breakfastPreferences.push("cà phê trứng");
  }
  if (hotelNearNightMarket && !requestedNightMarketVisit) {
    mustVisitPlaces = mustVisitPlaces.filter((place) => !isNightMarket(place));
    eveningPreferences = eveningPreferences.filter((place) => !isNightMarket(place));
  }
  if (requestedNightMarketVisit && !mustVisitPlaces.some(isNightMarket)) {
    mustVisitPlaces.push("chợ đêm");
  }
  if (repeatNightMarketEveryEvening && !eveningPreferences.some(isNightMarket)) {
    eveningPreferences.push("chợ đêm");
  }

  const normMsg = normalized(message);

  // 1. Số người thông minh (People Resolution)
  let resolvedPeople = 1; // Mặc định khách đi solo/cá nhân là 1 người
  const explicitPeopleMatch = normMsg.match(/(\d+)\s*(?:nguoi|dua|ban|pax|khach)/);
  if (explicitPeopleMatch) {
    resolvedPeople = Math.max(1, parseInt(explicitPeopleMatch[1], 10));
  } else if (
    normMsg.includes("2 dua") ||
    normMsg.includes("hai dua") ||
    normMsg.includes("2 nguoi") ||
    normMsg.includes("hai nguoi") ||
    normMsg.includes("cap doi") ||
    normMsg.includes("vo chong") ||
    normMsg.includes("nguoi yeu")
  ) {
    resolvedPeople = 2;
  } else if (typeof raw.people === "number" && raw.people > 0) {
    // Chỉ theo LLM nếu không có đại từ xưng hô số ít rõ ràng ("t", "tao", "tôi", "mình")
    const isExplicitSolo = /\b(t|tao|toi|to|minh|em|solo|1 minh|mot minh|doc hanh)\b/.test(normMsg);
    resolvedPeople = isExplicitSolo ? 1 : raw.people;
  }

  // 2. Ràng buộc phủ định & Chế độ ăn uống (Negative Constraints & Dietary Restrictions)
  const dietaryRestrictions: string[] = [];
  const negativePreferences: string[] = [];

  // Ràng buộc: KHÔNG ĂN CHAY
  if (
    normMsg.includes("khong an chay") ||
    normMsg.includes("ko an chay") ||
    normMsg.includes("k an chay") ||
    normMsg.includes("khong chay") ||
    normMsg.includes("ko chay") ||
    normMsg.includes("k chay") ||
    normMsg.includes("dung cho quan chay") ||
    normMsg.includes("dung an chay") ||
    normMsg.includes("khong thich chay") ||
    normMsg.includes("khong thich an chay")
  ) {
    dietaryRestrictions.push("không ăn chay");
    negativePreferences.push("chay", "vegetarian", "vegan");
  }

  // Ràng buộc: KHÔNG ĂN HẢI SẢN
  if (
    normMsg.includes("khong an hai san") ||
    normMsg.includes("ko an hai san") ||
    normMsg.includes("k an hai san") ||
    normMsg.includes("di ung hai san") ||
    normMsg.includes("khong hai san") ||
    normMsg.includes("ko hai san")
  ) {
    dietaryRestrictions.push("không ăn hải sản");
    negativePreferences.push("hải sản", "hai san", "seafood");
  }

  // Ràng buộc: KHÔNG ĂN CAY
  if (normMsg.includes("khong an cay") || normMsg.includes("ko an cay") || normMsg.includes("khong cay")) {
    dietaryRestrictions.push("không ăn cay");
    negativePreferences.push("cay", "spicy");
  }

  // Làm sạch triệt để: Nếu user cấm gì, TUYỆT ĐỐI KHÔNG để lọt vào danh mục sở thích hay món ăn!
  let cleanBreakfast = parseArr(rawMeals.breakfast);
  let cleanLunch = parseArr(rawMeals.lunch);
  let cleanDinner = parseArr(rawMeals.dinner);
  let cleanGeneral = parseArr(rawMeals.general || rawMeals.any);
  let cleanActsGeneral = parseArr(rawActs.general);

  // === Deterministic Keyword Harvester (Bảo đảm không bao giờ sót sở thích) ===
  const detectedInterests = new Set<string>(interests);

  if (normMsg.includes("ca phe") || normMsg.includes("cafe") || normMsg.includes("coffee")) {
    detectedInterests.add("cà phê");
    if (!cleanGeneral.some((m) => m.toLowerCase().includes("cà phê") || m.toLowerCase().includes("cafe"))) {
      cleanGeneral.push("cà phê");
    }
  }
  if (
    normMsg.includes("thien nhien") ||
    normMsg.includes("rung thong") ||
    normMsg.includes("san may") ||
    normMsg.includes("doi nui") ||
    normMsg.includes("thac") ||
    normMsg.includes("suoi")
  ) {
    detectedInterests.add("thiên nhiên");
    if (!cleanActsGeneral.some((a) => a.toLowerCase().includes("thiên nhiên"))) {
      cleanActsGeneral.push("thiên nhiên");
    }
  }
  if (normMsg.includes("am thuc") || normMsg.includes("an uong") || normMsg.includes("an vat") || normMsg.includes("dac san")) {
    detectedInterests.add("ẩm thực");
    if (!cleanGeneral.some((m) => m.toLowerCase().includes("ẩm thực") || m.toLowerCase().includes("ăn vặt"))) {
      cleanGeneral.push("ẩm thực");
    }
  }
  if (normMsg.includes("check-in") || normMsg.includes("checkin") || normMsg.includes("song ao") || normMsg.includes("chup anh") || normMsg.includes("chup hinh")) {
    detectedInterests.add("check-in");
    if (!cleanActsGeneral.some((a) => a.toLowerCase().includes("check-in"))) {
      cleanActsGeneral.push("check-in");
    }
  }
  if (normMsg.includes("van hoa") || normMsg.includes("lich su") || normMsg.includes("kien truc") || normMsg.includes("tam linh") || normMsg.includes("chua")) {
    detectedInterests.add("văn hóa");
  }
  if (normMsg.includes("chill") || normMsg.includes("nghi duong") || normMsg.includes("yen tinh") || normMsg.includes("thu thai")) {
    detectedInterests.add("chill");
  }
  if (normMsg.includes("phuot") || normMsg.includes("kham pha") || normMsg.includes("mao hiem")) {
    detectedInterests.add("khám phá");
  }

  interests = Array.from(detectedInterests);

  // Vibe Resolution: Nếu LLM để mặc định "tổng hợp" thì nâng cấp theo sở thích đã nhận diện
  let resolvedVibe = vibe;
  if (resolvedVibe === "tổng hợp" || !resolvedVibe) {
    if (interests.includes("cà phê") && interests.includes("thiên nhiên")) {
      resolvedVibe = "cà phê & thiên nhiên";
    } else if (interests.includes("cà phê") || interests.includes("chill")) {
      resolvedVibe = "chill & cà phê";
    } else if (interests.includes("thiên nhiên")) {
      resolvedVibe = "thiên nhiên & khám phá";
    } else if (interests.includes("ẩm thực")) {
      resolvedVibe = "ẩm thực trải nghiệm";
    } else if (interests.includes("văn hóa")) {
      resolvedVibe = "văn hóa & lịch sử";
    } else if (interests.includes("check-in")) {
      resolvedVibe = "check-in & chụp ảnh";
    } else if (interests.length > 0) {
      resolvedVibe = interests.slice(0, 2).join(" & ");
    }
  }

  if (negativePreferences.length > 0) {
    const isNeg = (val: string) => negativePreferences.some((neg) => normalized(val).includes(normalized(neg)));
    interests = interests.filter((i) => !isNeg(i));
    mustVisitPlaces = mustVisitPlaces.filter((p) => !isNeg(p));
    cleanBreakfast = cleanBreakfast.filter((m) => !isNeg(m));
    cleanLunch = cleanLunch.filter((m) => !isNeg(m));
    cleanDinner = cleanDinner.filter((m) => !isNeg(m));
    cleanGeneral = cleanGeneral.filter((m) => !isNeg(m));
    cleanActsGeneral = cleanActsGeneral.filter((a) => !isNeg(a));
  }

  // 3. Phân tích ngân sách (Budget Resolution)
  let resolvedBudget: "low" | "medium" | "high" = ["low", "medium", "high"].includes(raw.budget) ? raw.budget : "medium";
  if (
    normMsg.includes("thoai mai") ||
    normMsg.includes("khong gioi han") ||
    normMsg.includes("tuy thich") ||
    normMsg.includes("luxury") ||
    normMsg.includes("sang chanh") ||
    normMsg.includes("xin")
  ) {
    resolvedBudget = "high";
  } else if (normMsg.includes("sinh vien") || normMsg.includes("tiet kiem") || normMsg.includes("gia re") || normMsg.includes("budget")) {
    resolvedBudget = "low";
  }

  return {
    city: cityFromMessage(message) || (typeof raw.city === "string" && raw.city ? raw.city.trim() : "Đà Lạt"),
    days: typeof raw.days === "number" && raw.days > 0 ? Math.min(raw.days, 7) : 1,
    people: resolvedPeople,
    budget: resolvedBudget,
    interests,
    mustVisitPlaces,
    dietaryRestrictions,
    negativePreferences,
    mealPreferences: {
      breakfast: cleanBreakfast.length > 0 ? cleanBreakfast : breakfastPreferences,
      lunch: cleanLunch,
      dinner: cleanDinner,
      general: cleanGeneral,
    },
    activityPreferences: {
      morning: parseArr(rawActs.morning),
      afternoon: parseArr(rawActs.afternoon),
      evening: eveningPreferences,
      general: cleanActsGeneral,
    },
    spatialConstraints: {
      hotelNear: hotelNearNightMarket
        ? "chợ đêm"
        : typeof rawSpatial.hotelNear === "string" ? rawSpatial.hotelNear.trim() : null,
      accommodationLocation:
        hotelCity ||
        (typeof rawSpatial.accommodationLocation === "string"
          ? rawSpatial.accommodationLocation.trim()
          : null),
      diningLocation:
        diningCity ||
        (typeof rawSpatial.diningLocation === "string" ? rawSpatial.diningLocation.trim() : null),
      diningNear: typeof rawSpatial.diningNear === "string" ? rawSpatial.diningNear.trim() : null,
      activityNear: typeof rawSpatial.activityNear === "string" ? rawSpatial.activityNear.trim() : null,
    },
    vibe: resolvedVibe,
  };
}
