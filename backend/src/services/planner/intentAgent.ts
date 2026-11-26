/**
 * Agent 1 — Intent Extraction
 *
 * Trích xuất structured intent từ câu nói tự nhiên của user.
 * Phân biệt rõ: slot-specific requirements vs general preferences.
 * Không hallucinate vibe hay meal preferences.
 */

import { callLLMForJSON } from "../llmService";
import { ExtractedIntent } from "./types";

export interface BasicLLMIntent {
  city: string | null;
  days: number | null;
  people: number | null;
  budgetVnd: number | null;
  interests: string[];
}

/**
 * Trích xuất ý định cốt lõi bằng LLM (LLM-First).
 * Đọc hiểu ngôn ngữ tự nhiên sâu: phát hiện thành phố (kể cả tên lóng/biệt danh như 'đảo ngọc', 'xứ sở sương mù', 'thủ đô'),
 * số ngày, số người và ngân sách.
 * Trả về null nếu LLM chưa kết nối hoặc gặp lỗi mạng để caller tự động fallback sang thủ công.
 */
export async function extractBasicIntentWithLLM(message: string): Promise<BasicLLMIntent | null> {
  const prompt = `Bạn là trợ lý phân tích yêu cầu du lịch chuyên nghiệp. Hãy đọc câu của người dùng và trích xuất thông tin dưới dạng JSON chuẩn.
Câu người dùng: "${message}"

QUY TẮC BÓC TÁCH:
1. city: Tên thành phố du lịch tại Việt Nam (VD: "Đà Lạt", "Đà Nẵng", "Hà Nội", "Phú Quốc", "Hội An", "Nha Trang", "Sa Pa", "Huế", "Ninh Bình", "Quy Nhơn", "Hạ Long", "Vũng Tàu", "Cần Thơ", "TP. Hồ Chí Minh"...).
   - Tự nhận diện biệt danh: "đảo ngọc" -> "Phú Quốc", "thủ đô"/"phố cổ" -> "Hà Nội", "cố đô" -> "Huế", "thành phố hoa phượng đỏ" -> "Hải Phòng", "thành phố ngàn hoa"/"xứ sương mù" -> "Đà Lạt".
   - Nếu người dùng KHÔNG nhắc đến thành phố hoặc điểm đến nào, BẮT BUỘC để city là null.
2. days: Số ngày của chuyến đi (số nguyên). VD: "3 ngày 2 đêm" -> 3, "2 ngày" -> 2, "4N3Đ" -> 4, "cuối tuần" -> 2.
   - Nếu người dùng KHÔNG nhắc đến số ngày hoặc thời gian chuyến đi, BẮT BUỘC để days là null.
3. people: Số người tham gia (số nguyên). Mặc định 2 nếu không nhắc rõ.
4. budgetVnd: Số tiền ngân sách theo VND (số nguyên, VD: "5 triệu" -> 5000000, "8 củ" -> 8000000). Nếu không có, để null.
5. interests: Mảng các sở thích, hoạt động hoặc món ăn người dùng mong muốn trải nghiệm.

BẮT BUỘC chỉ trả về JSON thuần túy, không có thẻ markdown (\`\`\`json) hay văn bản nào khác:
{
  "city": string | null,
  "days": number | null,
  "people": number | null,
  "budgetVnd": number | null,
  "interests": string[]
}`;

  try {
    const raw = await callLLMForJSON<BasicLLMIntent>(prompt, { maxTokens: 400, temperature: 0.1 });
    if (!raw || typeof raw !== "object") return null;

    let canonicalCity: string | null = null;
    if (typeof raw.city === "string" && raw.city.trim().length > 0) {
      const rawCityNorm = normalized(raw.city);
      const matchAlias = CITY_ALIASES.find((c) =>
        c.aliases.some((a) => normalized(a) === rawCityNorm || rawCityNorm.includes(normalized(a)))
      );
      if (matchAlias) {
        canonicalCity = matchAlias.canonical;
      } else {
        const matchOther = KNOWN_OTHER_DESTINATIONS.find((c) =>
          c.aliases.some((a) => normalized(a) === rawCityNorm || rawCityNorm.includes(normalized(a)))
        );
        canonicalCity = matchOther ? matchOther.canonical : raw.city.trim();
      }
    }

    const days = typeof raw.days === "number" && raw.days > 0 ? Math.min(raw.days, 14) : null;
    const people = typeof raw.people === "number" && raw.people > 0 ? raw.people : 2;
    const budgetVnd = typeof raw.budgetVnd === "number" && raw.budgetVnd > 0 ? raw.budgetVnd : null;
    const interests = Array.isArray(raw.interests) ? raw.interests.map(String).filter(Boolean) : [];

    return {
      city: canonicalCity,
      days,
      people,
      budgetVnd,
      interests,
    };
  } catch {
    // LLM chưa kết nối hoặc lỗi -> trả về null để tự động fallback sang thủ công
    return null;
  }
}

export const CITY_ALIASES: Array<{ canonical: string; aliases: string[] }> = [
  { canonical: "Đà Lạt", aliases: ["da lat", "đà lạt", "xu suong mu", "xứ sương mù", "thanh pho ngan hoa", "thành phố ngàn hoa"] },
  { canonical: "Đà Nẵng", aliases: ["da nang", "đà nẵng"] },
  { canonical: "Nha Trang", aliases: ["nha trang"] },
  { canonical: "Huế", aliases: ["hue", "huế", "co do", "cố đô"] },
  { canonical: "Hội An", aliases: ["hoi an", "hội an"] },
  { canonical: "Hà Nội", aliases: ["ha noi", "hà nội", "thu do", "thủ đô"] },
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

  // Phát hiện cấu trúc Điểm xuất phát -> Điểm đến: "từ [Origin] đi/vào/đến [Destination]"
  const routeMatch = text.match(/(?:tu|từ)\s+([a-z0-9\s]+?)\s+(?:vao|vào|den|đến|ra|di|đi|toi|tới)\s+([a-z0-9\s]+)/i);
  if (routeMatch) {
    const destStr = routeMatch[2];
    for (const city of CITY_ALIASES) {
      if (city.aliases.some((a) => destStr.includes(normalized(a)))) {
        return city.canonical;
      }
    }
  }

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
    "ngan sach",
    "budget",
    "chill",
  ].map(normalized);

  const DAY_COUNT_RE = /(?:(\d+)\s*(?:ngày|ngay|đêm|dem|n\b)|(\d+)\s*n\s*\d+\s*[đd])/i;
  const specificFoodDrinkCitySuffix = /\b(?:ca phe|bun|mi|banh|ga|lau|nuong|chao|che|tra|xoi|com|sushi|(?:pho(?!\s*co\b))|nem|oc|bun cha|mi quang)\b/i;

  for (const city of CITY_ALIASES) {
    const matchesAlias = city.aliases.some((alias) => {
      const normalizedAlias = normalized(alias);
      if (!text.includes(normalizedAlias)) return false;

      if (specificFoodDrinkCitySuffix.test(text)) {
        const beforeCity = text.slice(0, text.indexOf(normalizedAlias));
        const afterCity = text.slice(text.indexOf(normalizedAlias) + normalizedAlias.length);
        const cityUsedAsDishOrigin =
          specificFoodDrinkCitySuffix.test(beforeCity.slice(-20)) &&
          !/(?:\s(?:o|tai|gan|near|at)\s)/.test(`${beforeCity.slice(-20)} ${normalizedAlias} ${afterCity.slice(0, 20)}`);
        if (cityUsedAsDishOrigin) return false;
      }

      // Có số ngày chuyến đi (VD: "Đà Lạt 3 ngày 2 đêm", "Phú Quốc 4N3Đ")
      const hasDayCount = DAY_COUNT_RE.test(text);

      // Tên thành phố nằm ở đầu câu lệnh (VD: "Đà Lạt 3 ngày...", "Hà Nội 2N1Đ...")
      const isStartOfSentence = new RegExp(`(?:^|[.,!?;\\n])\\s*${normalizedAlias}\\b`).test(text);

      const hasTravelContext = explicitTravelContext.some((ctx) =>
        text.includes(ctx) && text.includes(normalizedAlias)
      );

      const hasExplicitCityClue = new RegExp(`(?:${explicitTravelContext.join("|")})[\\s\\S]{0,25}${normalizedAlias}\\b|${normalizedAlias}[\\s\\S]{0,25}(?:${explicitTravelContext.join("|")})`).test(text);

      return hasDayCount || isStartOfSentence || hasTravelContext || hasExplicitCityClue;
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

/**
 * Bóc tách ngân sách thực tế bằng VND từ ngôn ngữ tự nhiên tiếng Việt.
 * Hỗ trợ các dạng: "5 củ", "4.5tr", "5 triệu", "10m", "500k", "5.000.000đ", "2tr/người".
 */
export function extractBudgetVnd(message: string, people: number = 1): { targetBudgetVnd: number | null; budgetLevel: "low" | "medium" | "high" } {
  const norm = normalized(message);

  const isPerPerson = /(?:\/|\bmỗi\s*|\bmoi\s*|\b1\s*|\bmot\s*|\bcho\s*mỗi\s*|\bcho\s*moi\s*)(?:người|nguoi|pax|đứa|dua|bạn|ban|khách|khach)\b/i.test(norm) ||
                      /(?:mỗi\s*người|moi\s*nguoi|tren\s*dau\s*nguoi|trên\s*đầu\s*người)/i.test(norm);

  // 1. Nhóm triệu (triệu, tr, m, củ, cu)
  const millionMatch = norm.match(/(?:ngan sach|kinh phi|chi phi|tam|khoang|duoi|toi da|budget|het)?\s*(\d+(?:[.,]\d+)?)\s*(?:trieu|tr\b|m\b|cu\b)/i);
  if (millionMatch) {
    const valStr = millionMatch[1].replace(",", ".");
    const val = parseFloat(valStr);
    if (!isNaN(val) && val > 0 && val < 500) {
      const base = Math.round(val * 1_000_000);
      const total = isPerPerson ? base * Math.max(1, people) : base;
      const level = total / Math.max(1, people) < 1_000_000 ? "low" : total / Math.max(1, people) > 3_000_000 ? "high" : "medium";
      return { targetBudgetVnd: total, budgetLevel: level };
    }
  }

  // 2. Nhóm nghìn (k, nghìn, ngàn)
  const thousandMatch = norm.match(/(?:ngan sach|kinh phi|chi phi|tam|khoang|duoi|toi da|budget|het)?\s*(\d+(?:[.,]\d+)?)\s*(?:k\b|nghin|ngan)/i);
  if (thousandMatch) {
    const valStr = thousandMatch[1].replace(",", ".");
    const val = parseFloat(valStr);
    if (!isNaN(val) && val > 0 && val < 100_000) {
      const base = Math.round(val * 1_000);
      const total = isPerPerson ? base * Math.max(1, people) : base;
      const level = total / Math.max(1, people) < 1_000_000 ? "low" : "medium";
      return { targetBudgetVnd: total, budgetLevel: level };
    }
  }

  // 3. Dạng số đầy đủ: 5.000.000 / 5,000,000 / 5000000
  const fullNumMatch = norm.match(/(?:ngan sach|kinh phi|chi phi|tam|khoang|duoi|toi da|budget|het)?\s*(\d{1,3}(?:[.,]\d{3}){1,3}|\d{6,9})\s*(?:vnd|d|dong)?/i);
  if (fullNumMatch) {
    const cleanNum = fullNumMatch[1].replace(/[.,]/g, "");
    const val = parseInt(cleanNum, 10);
    if (!isNaN(val) && val >= 100_000 && val <= 500_000_000) {
      const total = isPerPerson ? val * Math.max(1, people) : val;
      const level = total / Math.max(1, people) < 1_000_000 ? "low" : total / Math.max(1, people) > 3_000_000 ? "high" : "medium";
      return { targetBudgetVnd: total, budgetLevel: level };
    }
  }

  // Fallback phân loại
  if (norm.includes("sinh vien") || norm.includes("tiet kiem") || norm.includes("gia re") || norm.includes("budget")) {
    return { targetBudgetVnd: null, budgetLevel: "low" };
  }
  if (norm.includes("luxury") || norm.includes("sang chanh") || norm.includes("thoai mai") || norm.includes("xin") || norm.includes("5 sao") || norm.includes("cao cap")) {
    return { targetBudgetVnd: null, budgetLevel: "high" };
  }

  return { targetBudgetVnd: null, budgetLevel: "medium" };
}

export interface LLMIntentWithEvidence {
  city: string | null;
  days: number | null;
  people: number | null;
  budget: "low" | "medium" | "high" | null;
  targetBudgetVnd: number | null;
  interests: string[];
  mustVisitPlaces: string[];
  dietaryRestrictions: string[];
  negativePreferences: string[];
  mealPreferences: {
    breakfast: string[];
    lunch: string[];
    dinner: string[];
    general: string[];
  };
  activityPreferences: {
    morning: string[];
    afternoon: string[];
    evening: string[];
    general: string[];
  };
  spatialConstraints: {
    hotelNear: string | null;
    accommodationLocation: string | null;
    diningLocation: string | null;
    diningNear: string | null;
    activityNear: string | null;
  };
  vibe: string | null;
  evidence?: {
    city?: string | null;
    days?: string | null;
    people?: string | null;
    budget?: string | null;
    dietary?: string[];
    negatives?: string[];
    mustVisit?: string[];
  };
  ambiguities?: Array<{
    field: string;
    issue: string;
    clarificationQuestion: string;
    suggestedOptions?: string[];
  }>;
}

/**
 * Kiểm tra xem chuỗi bằng chứng (evidence) trích xuất bởi LLM có thực sự nằm trong câu user không.
 */
export function isEvidenceInMessage(evidence: string | null | undefined, message: string): boolean {
  if (!evidence || typeof evidence !== "string" || !evidence.trim()) return false;
  const normEv = normalized(evidence.trim());
  const normMsg = normalized(message);
  return normMsg.includes(normEv);
}

/**
 * Hardcore Backend Validator & Harmonizer:
 * LLM quyết định người dùng muốn gì (NLU), Backend kiểm tra các ràng buộc thực tế và dữ liệu:
 * 1. Kiểm tra biên: days (1-14), people (>= 1), targetBudgetVnd.
 * 2. Xác minh evidence: trích dẫn có thực sự nằm trong câu không.
 * 3. Chuẩn hóa tên thành phố theo Canonical Database.
 * 4. Đối chiếu cảnh báo với các pattern số chặt chẽ (không âm thầm nuốt lỗi).
 * 5. Giữ trọn vẹn negativePreferences & dietaryRestrictions của LLM và loại bỏ mâu thuẫn.
 */
export function validateAndHarmonizeIntent(
  raw: any,
  message: string,
  isDegraded: boolean = false
): ExtractedIntent {
  const normMsg = normalized(message);

  const parseArr = (val: any): string[] =>
    Array.isArray(val)
      ? val
          .filter((v: any) => typeof v === "string")
          .map((v: string) => v.trim())
          .filter((v: string) => v.length > 0)
      : [];

  const rawMeals = typeof raw?.mealPreferences === "object" && raw?.mealPreferences ? raw.mealPreferences : {};
  const rawActs = typeof raw?.activityPreferences === "object" && raw?.activityPreferences ? raw.activityPreferences : {};
  const rawSpatial = typeof raw?.spatialConstraints === "object" && raw?.spatialConstraints ? raw.spatialConstraints : {};
  const rawEvidence = typeof raw?.evidence === "object" && raw?.evidence ? raw.evidence : {};
  const rawAmbiguities = Array.isArray(raw?.ambiguities) ? raw.ambiguities : [];

  // --- 1. City Resolution & Canonicalization ---
  let canonicalCity: string = "Đà Lạt";
  const rawCity = typeof raw?.city === "string" ? raw.city.trim() : "";
  const cityClue = cityFromMessage(message);

  if (rawCity) {
    const rawCityNorm = normalized(rawCity);
    const matchAlias = CITY_ALIASES.find((c) =>
      c.aliases.some((a) => normalized(a) === rawCityNorm || rawCityNorm.includes(normalized(a)))
    );
    if (matchAlias) {
      canonicalCity = matchAlias.canonical;
    } else {
      const matchOther = KNOWN_OTHER_DESTINATIONS.find((c) =>
        c.aliases.some((a) => normalized(a) === rawCityNorm || rawCityNorm.includes(normalized(a)))
      );
      canonicalCity = matchOther ? matchOther.canonical : (cityClue || rawCity);
    }
  } else if (cityClue) {
    canonicalCity = cityClue;
  }

  // --- 2. Days Resolution ---
  let resolvedDays = 1;
  if (typeof raw?.days === "number" && raw.days > 0) {
    resolvedDays = Math.max(1, Math.min(Math.round(raw.days), 14));
  }
  // Cross-check: Nếu tin nhắn có pattern số ngày rõ ràng mà LLM trả về lệch và không có evidence
  const shorthandDayMatch = normMsg.match(/(?:(\d+)\s*(?:ngay|ngày|dem|đêm|n\b)|(\d+)\s*n\s*\d+\s*[đd])/i);
  if (shorthandDayMatch) {
    const regexDays = parseInt(shorthandDayMatch[1] || shorthandDayMatch[2], 10);
    if (regexDays > 0 && regexDays <= 14) {
      if (!isEvidenceInMessage(rawEvidence.days, message) || resolvedDays === 1) {
        resolvedDays = regexDays;
      }
    }
  }

  // --- 3. People Resolution ---
  let resolvedPeople = 2; // Mặc định 2 người nếu không nói rõ
  if (typeof raw?.people === "number" && raw.people > 0) {
    resolvedPeople = Math.max(1, Math.round(raw.people));
  }
  // Cross-check đối chiếu
  const explicitPeopleMatch = normMsg.match(/(\d+)\s*(?:nguoi|nguời|dua|đứa|ban|bạn|pax|khach|khách)/);
  if (explicitPeopleMatch) {
    const count = parseInt(explicitPeopleMatch[1], 10);
    if (count > 0 && count <= 50) {
      resolvedPeople = count;
    }
  } else if (
    normMsg.includes("2 vc") ||
    normMsg.includes("vợ chồng") ||
    normMsg.includes("vo chong") ||
    normMsg.includes("cặp đôi") ||
    normMsg.includes("cap doi") ||
    normMsg.includes("người yêu") ||
    normMsg.includes("nguoi yeu")
  ) {
    resolvedPeople = 2;
  } else if (normMsg.includes("gia đình") || normMsg.includes("gia dinh")) {
    if (!explicitPeopleMatch && (!raw?.people || raw.people === 1)) {
      resolvedPeople = 4;
    }
  } else if (/\b(solo|1 minh|mot minh|độc hành|doc hanh)\b/.test(normMsg)) {
    resolvedPeople = 1;
  }

  // --- 4. Budget Resolution ---
  const autoBudget = extractBudgetVnd(message, resolvedPeople);
  let resolvedTargetBudgetVnd: number | null = null;
  const isPerPersonPhrase = /(?:\/|\bmỗi\s*|\bmoi\s*|\b1\s*|\bmot\s*|\bcho\s*mỗi\s*|\bcho\s*moi\s*)(?:người|nguoi|pax|đứa|dua|bạn|ban|khách|khach)\b/i.test(normMsg) ||
                            /(?:mỗi\s*người|moi\s*nguoi|tren\s*dau\s*nguoi|trên\s*đầu\s*người)/i.test(normMsg);

  if (typeof raw?.targetBudgetVnd === "number" && raw.targetBudgetVnd > 0) {
    let baseVal = Math.round(raw.targetBudgetVnd);
    // Nếu tin nhắn có cụm /người rõ ràng mà số LLM trả về nhỏ (tương ứng giá 1 người), nhân với resolvedPeople
    if (isPerPersonPhrase && resolvedPeople > 1 && autoBudget.targetBudgetVnd && autoBudget.targetBudgetVnd === baseVal * resolvedPeople) {
      resolvedTargetBudgetVnd = autoBudget.targetBudgetVnd;
    } else if (isPerPersonPhrase && resolvedPeople > 1 && autoBudget.targetBudgetVnd && baseVal === autoBudget.targetBudgetVnd / resolvedPeople) {
      resolvedTargetBudgetVnd = autoBudget.targetBudgetVnd;
    } else {
      resolvedTargetBudgetVnd = baseVal;
    }
  } else if (autoBudget.targetBudgetVnd) {
    resolvedTargetBudgetVnd = autoBudget.targetBudgetVnd;
  }

  let resolvedBudget: "low" | "medium" | "high" = autoBudget.budgetLevel;
  if (["low", "medium", "high"].includes(raw?.budget)) {
    resolvedBudget = raw.budget;
  }

  // --- 5. Dietary & Negative Preferences (LLM-Led + Defense-in-Depth) ---
  const dietaryRestrictions = new Set<string>(parseArr(raw?.dietaryRestrictions));
  const negativePreferences = new Set<string>(parseArr(raw?.negativePreferences));

  // Kiểm tra an toàn: Bổ sung nếu câu có từ ngữ cấm hiển nhiên mà LLM bỏ sót
  if (/(?:khong|ko|k)\s*an\s*chay|(?:khong|ko|k)\s*chay|dung\s*an\s*chay/.test(normMsg)) {
    dietaryRestrictions.add("không ăn chay");
    negativePreferences.add("chay");
    negativePreferences.add("quán chay");
  }
  if (/(?:khong|ko|k)\s*an\s*hai\s*san|(?:di\s*ung|khong|ko)\s*hai\s*san/.test(normMsg)) {
    dietaryRestrictions.add("không ăn hải sản");
    negativePreferences.add("hải sản");
  }
  if (/(?:khong|ko|k)\s*an\s*cay|khong\s*cay/.test(normMsg)) {
    dietaryRestrictions.add("không ăn cay");
    negativePreferences.add("cay");
  }
  if (/(?:khong|ko|k|tranh)\s*(?:di\s*)?(?:bar|pub|club|vu truong)/.test(normMsg)) {
    negativePreferences.add("bar");
    negativePreferences.add("pub");
    negativePreferences.add("club");
    negativePreferences.add("vũ trường");
  }
  if (/(?:khong|ko|k|tranh)\s*(?:leo\s*nui|trekking|leo\s*treo)/.test(normMsg)) {
    negativePreferences.add("trekking");
    negativePreferences.add("leo núi");
  }

  const negArr = Array.from(negativePreferences);
  const isNegativeMatch = (term: string) =>
    negArr.some((neg) => {
      const nNeg = normalized(neg);
      const nTerm = normalized(term);
      return nTerm === nNeg || nTerm.includes(nNeg);
    });

  // --- 6. Interests & Must-Visit Places ---
  let interests = parseArr(raw?.interests).filter((i) => !isNegativeMatch(i));
  let mustVisitPlaces = parseArr(raw?.mustVisitPlaces).filter((p) => !isNegativeMatch(p));

  // Tránh để tên thành phố khác hoặc tên món ăn bị nhầm thành mustVisitPlaces
  const otherCityNames = CITY_ALIASES.map((c) => normalized(c.canonical));
  mustVisitPlaces = mustVisitPlaces.filter((place) => {
    const pNorm = normalized(place);
    if (otherCityNames.some((c) => c === pNorm && c !== normalized(canonicalCity))) {
      return false;
    }
    return true;
  });

  // Chợ đêm
  if (mentionsNightMarket(message)) {
    if (explicitlyRequestsNightMarketVisit(message) && !mustVisitPlaces.some((p) => normalized(p).includes("cho dem"))) {
      mustVisitPlaces.push("chợ đêm");
    }
  }

  // --- 7. Meal & Activity Preferences ---
  const cleanBreakfast = parseArr(rawMeals.breakfast).filter((m) => !isNegativeMatch(m));
  const cleanLunch = parseArr(rawMeals.lunch).filter((m) => !isNegativeMatch(m));
  const cleanDinner = parseArr(rawMeals.dinner).filter((m) => !isNegativeMatch(m));
  const cleanGeneralMeals = parseArr(rawMeals.general).filter((m) => !isNegativeMatch(m));

  const cleanMorning = parseArr(rawActs.morning).filter((a) => !isNegativeMatch(a));
  const cleanAfternoon = parseArr(rawActs.afternoon).filter((a) => !isNegativeMatch(a));
  let cleanEvening = parseArr(rawActs.evening).filter((a) => !isNegativeMatch(a));
  const cleanGeneralActs = parseArr(rawActs.general).filter((a) => !isNegativeMatch(a));

  if (asksToRepeatNightMarketEveryEvening(message) && !cleanEvening.some((e) => normalized(e).includes("cho dem"))) {
    cleanEvening.push("chợ đêm");
  }

  // --- 8. Spatial Constraints ---
  let hotelNear: string | null = null;
  if (asksForHotelNearNightMarket(message)) {
    hotelNear = "chợ đêm";
  } else if (typeof rawSpatial.hotelNear === "string" && rawSpatial.hotelNear.trim()) {
    hotelNear = rawSpatial.hotelNear.trim();
  } else if (normMsg.includes("trung tam") || normMsg.includes("trung tâm")) {
    hotelNear = "trung tâm";
  }

  const accommodationLocation =
    hotelCityFromMessage(message) ||
    (typeof rawSpatial.accommodationLocation === "string" ? rawSpatial.accommodationLocation.trim() : null);

  const diningLocation =
    diningCityFromMessage(message) ||
    (typeof rawSpatial.diningLocation === "string" ? rawSpatial.diningLocation.trim() : null);

  // --- 9. Vibe Resolution ---
  let resolvedVibe = typeof raw?.vibe === "string" && raw.vibe.trim() ? raw.vibe.trim() : "tổng hợp";
  if (resolvedVibe === "tổng hợp" && interests.length > 0) {
    if (interests.includes("cà phê") && interests.includes("thiên nhiên")) {
      resolvedVibe = "cà phê & thiên nhiên";
    } else if (interests.includes("cà phê") || interests.includes("chill")) {
      resolvedVibe = "chill & cà phê";
    } else if (interests.includes("ẩm thực")) {
      resolvedVibe = "ẩm thực trải nghiệm";
    } else {
      resolvedVibe = interests.slice(0, 2).join(" & ");
    }
  }

  // --- 10. Ambiguities & Evidence ---
  const ambiguities = [...rawAmbiguities];
  if (!rawCity && !cityClue && !detectAnyCityCandidate(message)) {
    if (!ambiguities.some((a) => a.field === "city")) {
      ambiguities.push({
        field: "city",
        issue: "Người dùng chưa nói rõ thành phố hoặc điểm đến mong muốn",
        clarificationQuestion: "Bạn dự định đi du lịch ở thành phố hay điểm đến nào?",
        suggestedOptions: ["Đà Lạt", "Đà Nẵng", "Nha Trang", "Phú Quốc", "Hà Nội"],
      });
    }
  }

  return {
    city: canonicalCity,
    days: resolvedDays,
    people: resolvedPeople,
    budget: resolvedBudget,
    targetBudgetVnd: resolvedTargetBudgetVnd,
    interests,
    mustVisitPlaces,
    dietaryRestrictions: Array.from(dietaryRestrictions),
    negativePreferences: negArr,
    mealPreferences: {
      breakfast: cleanBreakfast,
      lunch: cleanLunch,
      dinner: cleanDinner,
      general: cleanGeneralMeals,
    },
    activityPreferences: {
      morning: cleanMorning,
      afternoon: cleanAfternoon,
      evening: cleanEvening,
      general: cleanGeneralActs,
    },
    spatialConstraints: {
      hotelNear,
      accommodationLocation,
      diningLocation,
      diningNear: typeof rawSpatial.diningNear === "string" ? rawSpatial.diningNear.trim() : null,
      activityNear: typeof rawSpatial.activityNear === "string" ? rawSpatial.activityNear.trim() : null,
    },
    vibe: resolvedVibe,
    evidence: {
      city: rawEvidence.city && isEvidenceInMessage(rawEvidence.city, message) ? rawEvidence.city : null,
      days: rawEvidence.days && isEvidenceInMessage(rawEvidence.days, message) ? rawEvidence.days : null,
      people: rawEvidence.people && isEvidenceInMessage(rawEvidence.people, message) ? rawEvidence.people : null,
      budget: rawEvidence.budget && isEvidenceInMessage(rawEvidence.budget, message) ? rawEvidence.budget : null,
      dietary: parseArr(rawEvidence.dietary).filter((d) => isEvidenceInMessage(d, message)),
      negatives: parseArr(rawEvidence.negatives).filter((n) => isEvidenceInMessage(n, message)),
      mustVisit: parseArr(rawEvidence.mustVisit).filter((m) => isEvidenceInMessage(m, message)),
    },
    ambiguities,
    isDegraded,
  };
}

/**
 * Heuristic Rule-based Fallback khi LLM sập hoặc offline.
 * Đánh dấu isDegraded: true để minh bạch với hệ thống và người dùng.
 */
export function extractIntentFallback(message: string): ExtractedIntent {
  const normMsg = normalized(message);

  let days = 1;
  const shorthandDayMatch = normMsg.match(/(?:(\d+)\s*(?:ngay|ngày|dem|đêm|n\b)|(\d+)\s*n\s*\d+\s*[đd])/i);
  if (shorthandDayMatch) {
    days = parseInt(shorthandDayMatch[1] || shorthandDayMatch[2], 10);
  }

  let people = 2;
  const peopleMatch = normMsg.match(/(\d+)\s*(?:nguoi|nguời|dua|đứa|ban|bạn|pax|khach|khách)/);
  if (peopleMatch) {
    people = parseInt(peopleMatch[1], 10);
  } else if (normMsg.includes("2 vc") || normMsg.includes("vợ chồng") || normMsg.includes("cặp đôi")) {
    people = 2;
  } else if (normMsg.includes("gia đình") || normMsg.includes("gia dinh")) {
    people = 4;
  } else if (/\b(solo|1 minh|mot minh|độc hành)\b/.test(normMsg)) {
    people = 1;
  }

  const parsedBudget = extractBudgetVnd(message, people);
  const city = cityFromMessage(message);

  const rawFallback = {
    city: city || null,
    days,
    people,
    budget: parsedBudget.budgetLevel,
    targetBudgetVnd: parsedBudget.targetBudgetVnd,
    interests: [],
    mustVisitPlaces: [],
    dietaryRestrictions: [],
    negativePreferences: [],
    mealPreferences: { breakfast: [], lunch: [], dinner: [], general: [] },
    activityPreferences: { morning: [], afternoon: [], evening: [], general: [] },
    spatialConstraints: { hotelNear: null, diningNear: null, activityNear: null },
    vibe: "tổng hợp",
    evidence: {
      days: shorthandDayMatch ? shorthandDayMatch[0] : null,
      people: peopleMatch ? peopleMatch[0] : null,
      budget: parsedBudget.targetBudgetVnd ? `${parsedBudget.targetBudgetVnd}đ` : null,
      city: city || null,
    },
    ambiguities: [],
  };

  return validateAndHarmonizeIntent(rawFallback, message, true);
}

/**
 * Trích xuất ý định du lịch theo triết lý LLM-Led + Backend Hardcore Validator.
 * LLM chịu trách nhiệm hiểu ngôn ngữ tự nhiên, trích xuất evidence nguyên văn và ambiguities.
 * Backend kiểm tra biên giá trị, xác thực evidence và chuẩn hóa CSDL.
 */
export async function extractIntent(message: string): Promise<ExtractedIntent> {
  const prompt = `Bạn là trợ lý NLU phân tích ý định du lịch. Hãy đọc câu của người dùng và trích xuất JSON intent du lịch chuẩn xác.
Đặc biệt quan trọng: Với mỗi trường quan trọng, BẮT BUỘC trích nguyên văn chuỗi gốc từ câu người dùng làm "evidence" để kiểm chứng.

QUY TẮC BÓC TÁCH:
1. city: Tên điểm đến (VD: "Đà Lạt", "Phú Quốc", "Đà Nẵng", "Hà Nội", "Nha Trang"...). Biệt danh: "xứ sương mù" -> "Đà Lạt", "đảo ngọc" -> "Phú Quốc". Nếu người dùng chỉ nói điểm xuất phát (VD: "từ Sài Gòn đi Đà Lạt") thì điểm đến là "Đà Lạt", không phải "Sài Gòn".
2. days: Số ngày đi (1-14). "3N2Đ" -> 3, "cuối tuần" -> 2.
3. people: Số người (số nguyên). "2 vc", "cặp đôi" -> 2. "gia đình" (không nói số) -> 4. "solo", "1 mình" -> 1. Mặc định 2.
4. budget: "low" | "medium" | "high".
5. targetBudgetVnd: Con số TỔNG CHI PHÍ cho cả chuyến đi tính bằng VND (VD: "5 củ" -> 5000000, "500k" -> 500000). ĐẶC BIỆT LƯU Ý: Nếu người dùng nói giá theo đầu người (VD: "1.5tr/người", "2tr mỗi người") cho N người thì BẮT BUỘC NHÂN VỚI SỐ NGƯỜI để ra tổng ngân sách (VD: 2 người × 1.5tr/người = 3000000). Không có -> null.
6. interests: Mảng sở thích (VD: ["cà phê", "săn mây", "check-in", "ẩm thực", "thiên nhiên"]).
7. mustVisitPlaces: Tên địa điểm cụ thể muốn ghé (VD: ["chợ đêm", "Langbiang", "Dinh Bảo Đại"]). Tuyệt đối không để tên món ăn hay tên thành phố vào đây.
8. dietaryRestrictions: Kiêng khem ăn uống (VD: ["không ăn chay", "dị ứng hải sản", "không ăn cay"]).
9. negativePreferences: Những thứ KHÔNG muốn/tránh (VD: ["chay", "hải sản", "bar", "pub", "leo núi", "ồn ào"]).
10. mealPreferences: { breakfast: [], lunch: [], dinner: [], general: [] }
11. activityPreferences: { morning: [], afternoon: [], evening: [], general: [] }
12. spatialConstraints: { hotelNear: null, accommodationLocation: null, diningLocation: null, diningNear: null, activityNear: null }
13. vibe: Phong cách chuyến đi ("chill", "khám phá", "nghỉ dưỡng", "check-in & chụp ảnh", "ẩm thực trải nghiệm"...).
14. evidence: Trích NGUYÊN VĂN từ trong câu người dùng:
    - city: chuỗi nói về điểm đến
    - days: chuỗi nói về số ngày (VD: "3n2đ")
    - people: chuỗi nói về số người (VD: "2 vc", "4 người")
    - budget: chuỗi nói về ngân sách (VD: "tầm 5 củ")
    - dietary: mảng chuỗi người dùng nói về kiêng ăn (VD: ["k ăn chay"])
    - negatives: mảng chuỗi nói về những điều muốn tránh (VD: ["tránh bar"])
    - mustVisit: mảng chuỗi tên địa điểm người dùng nhắc (VD: ["chợ đêm"])
15. ambiguities: Mảng các điểm chưa rõ ràng cần hỏi lại (nếu có): [{ "field": string, "issue": string, "clarificationQuestion": string, "suggestedOptions"?: string[] }]

VÍ DỤ FEW-SHOT:
Câu: "2 vc mình đi đà lạt 3n2đ tầm 5 củ, thích cafe chill săn mây, k ăn cay k đi bar"
{
  "city": "Đà Lạt",
  "days": 3,
  "people": 2,
  "budget": "medium",
  "targetBudgetVnd": 5000000,
  "interests": ["cà phê", "săn mây", "chill"],
  "mustVisitPlaces": [],
  "dietaryRestrictions": ["không ăn cay"],
  "negativePreferences": ["cay", "bar"],
  "mealPreferences": { "breakfast": [], "lunch": [], "dinner": [], "general": ["cà phê"] },
  "activityPreferences": { "morning": ["săn mây"], "afternoon": [], "evening": [], "general": ["cà phê"] },
  "spatialConstraints": { "hotelNear": null, "accommodationLocation": null, "diningLocation": null, "diningNear": null, "activityNear": null },
  "vibe": "chill & cà phê",
  "evidence": {
    "city": "đà lạt",
    "days": "3n2đ",
    "people": "2 vc",
    "budget": "tầm 5 củ",
    "dietary": ["k ăn cay"],
    "negatives": ["k ăn cay", "k đi bar"],
    "mustVisit": []
  },
  "ambiguities": []
}

Câu người dùng: "${message}"

BẮT BUỘC chỉ trả về JSON thuần túy, không có văn bản giải thích.`;

  try {
    const raw = await callLLMForJSON<LLMIntentWithEvidence>(prompt, { maxTokens: 1200, temperature: 0.1 });
    if (!raw || typeof raw !== "object") {
      console.warn("⚠️ [IntentAgent] LLM trả về object rỗng -> Dùng extractIntentFallback");
      return extractIntentFallback(message);
    }
    return validateAndHarmonizeIntent(raw, message, false);
  } catch (err: any) {
    console.error(`❌ [IntentAgent] LLM Intent Extraction thất bại (${err?.message}) -> Kích hoạt extractIntentFallback`);
    return extractIntentFallback(message);
  }
}
