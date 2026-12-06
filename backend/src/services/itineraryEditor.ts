/**
 * Itinerary Editor — Phân loại & thực thi ý định chỉnh sửa lịch trình từ NL.
 *
 * - classifyEditIntent: LLM phân loại và trích xuất ý định.
 *   → EditAction { ADD | REMOVE | REPLACE | REOPTIMIZE_ROUTE | ADJUST_BUDGET }
 * - applyItineraryEdit: thực thi DETERMINISTIC trên DB (không dùng LLM) —
 *   closed-world: chỉ chọn Place cùng thành phố, không bịa địa điểm.
 *
 * Không dùng regex để suy đoán ý người dùng. Mọi thay đổi ghi thẳng vào
 * Itinerary/ItineraryDay/ItineraryItem rồi trả trip đã cập nhật để UI đồng bộ.
 */
import { prisma } from "../db/prismaClient";
import { callLLMForJSON } from "./llmService";
import { haversineKm } from "./planner/routeOptimizer";

export type EditActionType =
  | "ADD"
  | "REMOVE"
  | "REPLACE"
  | "ADJUST_TIME"
  | "ADJUST_PEOPLE"
  | "ADJUST_DAYS"
  | "REOPTIMIZE_ROUTE"
  | "ADJUST_BUDGET"
  | "COMPOSITE"
  | "NONE";

export type PlaceCategory = "HOTEL" | "RESTAURANT" | "ATTRACTION" | "ACTIVITY";
export type EditScope = "ALL_TRIP" | "SINGLE_DAY" | "SINGLE_SLOT";
export type TimeSlot = "MORNING" | "NOON" | "AFTERNOON" | "EVENING" | "NIGHT";

export interface PlaceSearchCriteria {
  category?: PlaceCategory;
  query?: string;
  excludeKeywords?: string[];
  preferredKeywords?: string[];
  tags?: string[];
  timeSlot?: TimeSlot;
  maxPriceVnd?: number;
  minPriceVnd?: number;
  isFree?: boolean;
  priceLevel?: number;
  minRating?: number;
  nearPlaceName?: string;
  nearItemId?: string;
  maxDistanceKm?: number;
  sortBy?: "PRICE_ASC" | "PRICE_DESC" | "RATING_DESC" | "DISTANCE_ASC";
}

export interface EditAction {
  action: EditActionType;
  /** Bộ tiêu chí tìm kiếm/truy xuất do Agent quyết định */
  searchCriteria?: PlaceSearchCriteria;
  /** ID chính xác của ItineraryItem trong DB nếu Agent đã chỉ định qua Tool Call (O(1) exact lookup) */
  targetItemId?: string;
  /** ID địa điểm trong DB (Place.id) của hoạt động đang được nhắm tới */
  targetPlaceId?: string;
  /** Từ/cụm chỉ hoạt động cần sửa (VD: "quán ăn trưa", "cafe", "bất kỳ", "khách sạn"). */
  target?: string;
  /** Danh mục của target theo Schema DB Place ("HOTEL" | "RESTAURANT" | "ATTRACTION" | "ACTIVITY"). */
  targetCategory?: PlaceCategory;
  /** Cho REPLACE / ADD: hoạt động thay thế hoặc điểm muốn thêm. */
  replacement?: string;
  /** Danh mục của replacement theo Schema DB Place ("HOTEL" | "RESTAURANT" | "ATTRACTION" | "ACTIVITY"). */
  replacementCategory?: PlaceCategory;
  /** Nhãn đặc trưng hỗ trợ tìm kiếm (VD: ["ẩm thực chay"], ["chợ đêm"], ["view hoàng hôn"]). */
  replacementTags?: string[];
  /** Danh sách từ khóa cần loại trừ khi tìm kiếm thay thế (VD: ["lẩu gà lá é", "gà lá é"]) */
  excludeKeywords?: string[];
  /** 1-based; bỏ trống = áp toàn bộ / ngày đầu tùy hành động. */
  dayIndex?: number;
  /** Ngày cụ thể muốn xóa khi thực hiện bỏ/xóa ngày (VD: xóa ngày 3 -> targetDay = 3). */
  targetDay?: number;
  /** Phạm vi áp dụng: "ALL_TRIP" (cho cả chuyến đi, thường là HOTEL) | "SINGLE_DAY" | "SINGLE_SLOT". */
  scope?: EditScope;
  /** Khung giờ của hoạt động: "MORNING" | "NOON" | "AFTERNOON" | "EVENING" | "NIGHT". */
  timeSlot?: TimeSlot;
  /** Cho ADJUST_BUDGET (VND). */
  newBudgetVnd?: number;
  /** Cho ADJUST_TIME, định dạng chuẩn "HH:mm - HH:mm". */
  newTimeRange?: string;
  /** Cho ADJUST_PEOPLE. */
  newPeople?: number;
  /** Cho ADJUST_DAYS. */
  newDays?: number;
  /** Place ID do LLM chọn sau khi nhận danh sách retrieval đã được backend lọc. */
  replacementPlaceId?: string;
  /** Chế độ chọn mục tiêu: "specific" (cụ thể) | "any_compatible" (tự chọn linh hoạt) | "user_select" */
  targetSelectionMode?: "specific" | "any_compatible" | "user_select";
  /** Bỏ qua cảnh báo trùng lặp khi người dùng kiên quyết muốn thêm (VD: "vẫn muốn thêm", "cứ thêm đi"). */
  allowDuplicate?: boolean;
  /** Diễn giải ngắn gọn lý do Agent đề xuất điều chỉnh */
  reason?: string;
  /** Câu hỏi bắt buộc khi AI chưa đủ chắc chắn để tạo thay đổi. */
  clarificationQuestion?: string;
  /** Độ tin cậy do bộ phân tích ý định trả về (0..1). */
  confidence?: number;
  /** LLM xác định câu hiện tại đang nói tiếp đề xuất đang chờ xác nhận. */
  usePendingTarget?: boolean;
}

/** Chuẩn hóa tiếng Việt để so khớp không phân biệt dấu/case khi tìm Place trong database. */
export function normalized(text: string): string {
  return (text ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/đ/g, "d")
    .trim();
}

/** Kiểm tra xem chuỗi tìm kiếm có phải là danh mục / thuật ngữ chung (không phải tên riêng địa điểm). */
export function isGenericCategoryOrTerm(term: string): boolean {
  if (!term) return true;
  const norm = normalized(term);
  const genericTerms = [
    "ca phe", "cafe", "coffee", "tra sua", "quan an", "an trua", "an toi", "an sang",
    "nha hang", "am thuc", "hai san", "dac san", "mon khac", "quan khac", "cho khac",
    "diem khac", "bat ky", "cho nao", "cho dem", "check in", "ngam canh", "dao choi",
    "do uong", "chay", "an chay", "lau", "nuong", "pho", "bun", "com", "an vat",
    "di ca phe", "uong ca phe", "di an", "mon gi do", "quan nuoc", "tra", "khac", "diem hen"
  ];
  if (genericTerms.some((g) => norm === g || norm.startsWith(g + " ") || norm.endsWith(" " + g))) {
    return true;
  }
  const stripped = norm.replace(/\b(di|uong|an|quan|tiem|mon|cho|diem|thanh|sang|khac|bat ky|nao|chua|co|muon|ngay|dem)\b/g, "").trim();
  return stripped.length < 3;
}

/** Trích xuất và giải mã bộ tiêu chí tìm kiếm linh hoạt từ Tool Call của Agent hoặc câu nói người dùng. */
export function parseSearchCriteria(rawCriteria: any, message: string): PlaceSearchCriteria {
  const norm = normalized(message);
  const criteria: PlaceSearchCriteria = {};

  // 1. Category
  const allowedCats: PlaceCategory[] = ["HOTEL", "RESTAURANT", "ATTRACTION", "ACTIVITY"];
  if (rawCriteria?.category && allowedCats.includes(rawCriteria.category)) {
    criteria.category = rawCriteria.category;
  } else {
    if (/\b(cafe|ca phe|tra sua|quan nuoc|quan cafe|quan tra)\b/.test(norm)) {
      criteria.category = "ACTIVITY";
    } else if (/\b(quan|quan an|tiem an|cho an|bua an|mon an|an uong|an trua|an toi|an sang|do an|lau|nuong|chay|hai san|com|pho|bun|mi|am thuc)\b/.test(norm)) {
      criteria.category = "RESTAURANT";
    } else if (/\b(khach san|homestay|resort|nha nghi|cho o|luu tru)\b/.test(norm)) {
      criteria.category = "HOTEL";
    } else if (/\b(cho dem|cong vien|bao tang|thac|chua|nha tho|ho|doi|view|ngam canh|check in|quang truong)\b/.test(norm)) {
      criteria.category = "ATTRACTION";
    } else if (/\b(lan bien|cheo sup|cam trai|trekking|ve|tour|tro choi|giai tri)\b/.test(norm)) {
      criteria.category = "ACTIVITY";
    }
  }

  // 2. Query
  if (typeof rawCriteria?.query === "string" && rawCriteria.query.trim()) {
    criteria.query = rawCriteria.query.trim();
  }

  // 3. Price Ceiling: maxPriceVnd
  if (typeof rawCriteria?.maxPriceVnd === "number" && rawCriteria.maxPriceVnd > 0) {
    criteria.maxPriceVnd = Math.round(rawCriteria.maxPriceVnd);
  } else {
    const mMax = norm.match(/(?:duoi|toi da|<|tam|khoang|khong qua|it hon)\s*(\d+(?:[.,]\d+)?)\s*(k|nghin|ngan|ng|tr|trieu|vnd|d|dong)?(?:\s*tro xuong|\s*do lai)?/i);
    if (mMax) {
      let val = parseFloat(mMax[1].replace(",", "."));
      const unit = (mMax[2] || "").toLowerCase();
      if (unit === "tr" || unit === "trieu") val *= 1000000;
      else if (unit === "k" || unit === "nghin" || unit === "ngan" || unit === "ng" || val < 1000) val *= 1000;
      if (val > 0) criteria.maxPriceVnd = Math.round(val);
    }
  }

  // 4. Price Floor: minPriceVnd
  if (typeof rawCriteria?.minPriceVnd === "number" && rawCriteria.minPriceVnd > 0) {
    criteria.minPriceVnd = Math.round(rawCriteria.minPriceVnd);
  } else {
    // Chỉ bắt giá khi có đơn vị tiền tệ hoặc không bị nhầm với số sao/số người/số ngày
    const mMin = norm.match(/(?:tren|tu|>|it nhat|toi thieu)\s*(\d+(?:[.,]\d+)?)\s*(k|nghin|ngan|ng|tr|trieu|vnd|d|dong)(?:\s*tro len)?/i);
    if (mMin) {
      let val = parseFloat(mMin[1].replace(",", "."));
      const unit = (mMin[2] || "").toLowerCase();
      if (unit === "tr" || unit === "trieu") val *= 1000000;
      else if (unit === "k" || unit === "nghin" || unit === "ngan" || unit === "ng") val *= 1000;
      if (val > 0) criteria.minPriceVnd = Math.round(val);
    }
  }

  // 5. Free
  if (rawCriteria?.isFree === true || /\b(mien phi|free|khong ton tien|khong mat tien|khong mat ve|0d|0 dong)\b/.test(norm)) {
    criteria.isFree = true;
    criteria.maxPriceVnd = 0;
  }

  // 6. Rating: minRating
  if (typeof rawCriteria?.minRating === "number" && rawCriteria.minRating > 0) {
    criteria.minRating = Math.min(5, Math.max(1, rawCriteria.minRating));
  } else {
    const mRating = norm.match(/(?:tren|tu|danh gia|rating)\s*(\d(?:[.,]\d)?)\s*(?:sao|\*)/i);
    if (mRating) {
      criteria.minRating = parseFloat(mRating[1].replace(",", "."));
    }
  }

  // 7. Location: nearPlaceName
  if (typeof rawCriteria?.nearPlaceName === "string" && rawCriteria.nearPlaceName.trim()) {
    criteria.nearPlaceName = rawCriteria.nearPlaceName.trim();
  } else {
    const mNear = norm.match(/(?:gan|canh|sat|khu vuc|quanh|o gan|o quanh)\s+([a-z0-9\s]{2,25}?)(?:\s+(?:duoi|tam|khoang|gia|re|rating|sao|view|ngon|re nhat|[.,!?]|$))/i);
    if (mNear) {
      const landmark = mNear[1].trim();
      const isInvalidLandmark = /^(day|do|dau|diem nao|quan nao|cho nao|mon nao|khach san nao|cai nao|noi nao)\b/.test(landmark);
      if (!isInvalidLandmark && !isGenericCategoryOrTerm(landmark) && landmark.length >= 3) {
        criteria.nearPlaceName = landmark;
      }
    }
  }

  // 8. Distance: maxDistanceKm
  if (typeof rawCriteria?.maxDistanceKm === "number" && rawCriteria.maxDistanceKm > 0) {
    criteria.maxDistanceKm = rawCriteria.maxDistanceKm;
  } else {
    const mDist = norm.match(/(?:trong vong|ban kinh|khoang|tam)\s*(\d+(?:[.,]\d+)?)\s*(?:km|cay|kilomet)/i);
    if (mDist) {
      criteria.maxDistanceKm = parseFloat(mDist[1].replace(",", "."));
    }
  }

  // 9. Tags & Keywords
  const tags: string[] = [];
  if (Array.isArray(rawCriteria?.tags)) tags.push(...rawCriteria.tags.map(String));
  if (Array.isArray(rawCriteria?.preferredKeywords)) tags.push(...rawCriteria.preferredKeywords.map(String));

  const tagPatterns: Array<[RegExp, string]> = [
    [/\b(chay|an chay|com chay)\b/, "ẩm thực chay"],
    [/\b(lau)\b/, "lẩu"],
    [/\b(nuong|bbq)\b/, "nướng"],
    [/\b(hai san)\b/, "hải sản"],
    [/\b(cafe|ca phe)\b/, "cà phê"],
    [/\b(view ho|gan ho)\b/, "view hồ"],
    [/\b(view dep|ngam canh|hoang hon)\b/, "view đẹp"],
    [/\b(cho dem)\b/, "chợ đêm"],
    [/\b(check in|song ao)\b/, "chụp ảnh"],
    [/\b(yen tinh|chill)\b/, "yên tĩnh"],
  ];
  for (const [pattern, tag] of tagPatterns) {
    if (pattern.test(norm) && !tags.includes(tag)) {
      tags.push(tag);
    }
  }
  if (tags.length) criteria.tags = tags;

  // 10. Exclude Keywords
  if (Array.isArray(rawCriteria?.excludeKeywords)) {
    criteria.excludeKeywords = rawCriteria.excludeKeywords.map(String);
  }

  // 11. TimeSlot
  const timeSlots: TimeSlot[] = ["MORNING", "NOON", "AFTERNOON", "EVENING", "NIGHT"];
  if (rawCriteria?.timeSlot && timeSlots.includes(rawCriteria.timeSlot)) {
    criteria.timeSlot = rawCriteria.timeSlot;
  } else {
    if (/\b(sang|an sang|breakfast)\b/.test(norm)) criteria.timeSlot = "MORNING";
    else if (/\b(trua|an trua|lunch)\b/.test(norm)) criteria.timeSlot = "NOON";
    else if (/\b(chieu|xe|snack)\b/.test(norm)) criteria.timeSlot = "AFTERNOON";
    else if (/\b(toi|dinner|night|dem)\b/.test(norm)) criteria.timeSlot = "EVENING";
  }

  // 12. SortBy
  if (["PRICE_ASC", "PRICE_DESC", "RATING_DESC", "DISTANCE_ASC"].includes(rawCriteria?.sortBy)) {
    criteria.sortBy = rawCriteria.sortBy;
  } else {
    if (/\b(re nhat|gia thap nhat|tiet kiem nhat|re hon|it ton nhat)\b/.test(norm)) {
      criteria.sortBy = "PRICE_ASC";
    } else if (/\b(gan nhat|tien duong nhat|gan day)\b/.test(norm)) {
      criteria.sortBy = "DISTANCE_ASC";
    } else if (/\b(tot nhat|ngon nhat|danh gia cao|rating cao|hot nhat)\b/.test(norm)) {
      criteria.sortBy = "RATING_DESC";
    } else if (/\b(dat nhat|mac nhat|cao cap nhat|sang trong nhat|dat hon|mac hon|cao hon|sang hon|cao cap hon|xin hon)\b/.test(norm)) {
      criteria.sortBy = "PRICE_DESC";
    }
  }

  return criteria;
}

/**
 * Retrieval Engine — Truy xuất địa điểm thực tế từ Database dựa trên tiêu chí do Agent quyết định.
 * Hỗ trợ lọc theo giá (max/min/free), vị trí/khoảng cách (Haversine), rating, danh mục, tags.
 */
export async function retrievePlaces(
  city: string,
  criteria?: PlaceSearchCriteria,
  options?: {
    excludeIds?: string[];
    referenceCoordinates?: { latitude: number; longitude: number } | null;
    take?: number;
  }
): Promise<Array<any>> {
  const takeCount = options?.take || 20;
  const where: any = { city };

  if (options?.excludeIds && options.excludeIds.length > 0) {
    where.id = { notIn: options.excludeIds };
  }

  if (criteria?.category) {
    where.category = criteria.category;
  }

  // Lọc giá cả linh hoạt
  if (criteria?.isFree) {
    where.OR = [
      { avgPriceVnd: { lte: 0 } },
      { avgPriceVnd: null, entryFee: 0 },
    ];
  } else {
    const priceCond: any = {};
    if (typeof criteria?.maxPriceVnd === "number") {
      priceCond.lte = criteria.maxPriceVnd;
    }
    if (typeof criteria?.minPriceVnd === "number") {
      priceCond.gte = criteria.minPriceVnd;
    }
    if (Object.keys(priceCond).length > 0) {
      where.avgPriceVnd = priceCond;
    }
  }

  // Lọc đánh giá sao
  if (typeof criteria?.minRating === "number") {
    where.rating = { gte: criteria.minRating };
  }

  // Lọc phân hạng giá
  if (typeof criteria?.priceLevel === "number") {
    where.priceLevel = criteria.priceLevel;
  }

  let candidates = await prisma.place.findMany({
    where,
    take: 100, // Lấy pool lớn để xếp hạng và tính khoảng cách
  });

  // Tọa độ tham chiếu để tính khoảng cách
  let refCoords: { latitude: number; longitude: number } | null = options?.referenceCoordinates || null;
  if (!refCoords && criteria?.nearPlaceName) {
    const landmark = await prisma.place.findFirst({
      where: {
        city,
        name: { contains: criteria.nearPlaceName, mode: "insensitive" },
        latitude: { not: null },
        longitude: { not: null },
      },
      select: { latitude: true, longitude: true, name: true },
    });
    if (landmark?.latitude && landmark?.longitude) {
      refCoords = { latitude: landmark.latitude, longitude: landmark.longitude };
    }
  }

  // Tính khoảng cách Haversine cho từng địa điểm
  let scored = candidates.map((p) => {
    let distanceKm: number | undefined = undefined;
    if (refCoords && p.latitude && p.longitude) {
      const d = haversineKm(refCoords.latitude, refCoords.longitude, p.latitude, p.longitude);
      distanceKm = Math.round(d * 10) / 10;
    }
    return { ...p, distanceKm };
  });

  // Lọc theo bán kính tối đa nếu có yêu cầu
  if (typeof criteria?.maxDistanceKm === "number" && refCoords) {
    const maxDist = criteria.maxDistanceKm;
    const withinRadius = scored.filter((p) => p.distanceKm !== undefined && p.distanceKm <= maxDist);
    if (withinRadius.length > 0) scored = withinRadius;
  }

  // Loại trừ từ khóa do Agent chỉ định
  if (criteria?.excludeKeywords && criteria.excludeKeywords.length > 0) {
    const excludes = criteria.excludeKeywords.map((k) => normalized(k)).filter(Boolean);
    if (excludes.length > 0) {
      const nonExcluded = scored.filter((p) => {
        const pNorm = normalized(p.name);
        return !excludes.some((ex) => pNorm.includes(ex));
      });
      if (nonExcluded.length > 0) scored = nonExcluded;
    }
  }

  // Xếp hạng (Sorting) do Agent quyết định
  const queryTokens = criteria?.query
    ? normalized(criteria.query).split(/\s+/).filter((t) => t.length >= 2 && !GENERIC_REPLACE_WORDS.has(t))
    : [];
  const targetTags = criteria?.tags || [];

  if (criteria?.sortBy === "PRICE_ASC") {
    scored.sort((a, b) => (a.avgPriceVnd ?? Infinity) - (b.avgPriceVnd ?? Infinity) || (b.rating ?? 0) - (a.rating ?? 0));
  } else if (criteria?.sortBy === "PRICE_DESC") {
    scored.sort((a, b) => (b.avgPriceVnd ?? 0) - (a.avgPriceVnd ?? 0) || (b.rating ?? 0) - (a.rating ?? 0));
  } else if (criteria?.sortBy === "DISTANCE_ASC" && refCoords) {
    scored.sort((a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity) || (b.rating ?? 0) - (a.rating ?? 0));
  } else if (criteria?.sortBy === "RATING_DESC") {
    scored.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || (a.avgPriceVnd ?? Infinity) - (b.avgPriceVnd ?? Infinity));
  } else {
    // Sắp xếp tổng hợp (Composite ranking)
    scored.sort((a, b) => {
      let scoreA = (a.rating || 3.5) / 5;
      let scoreB = (b.rating || 3.5) / 5;

      const aNorm = normalized(a.name);
      const bNorm = normalized(b.name);

      for (const t of queryTokens) {
        if (aNorm.includes(t)) scoreA += 1.5;
        if (bNorm.includes(t)) scoreB += 1.5;
      }

      for (const tag of targetTags) {
        const tNorm = normalized(tag);
        if (a.tags?.some((t: string) => normalized(t).includes(tNorm)) || aNorm.includes(tNorm)) scoreA += 2.0;
        if (b.tags?.some((t: string) => normalized(t).includes(tNorm)) || bNorm.includes(tNorm)) scoreB += 2.0;
      }

      if (a.distanceKm !== undefined) scoreA -= Math.min(a.distanceKm * 0.1, 1.0);
      if (b.distanceKm !== undefined) scoreB -= Math.min(b.distanceKm * 0.1, 1.0);

      return scoreB - scoreA;
    });
  }

  return scored.slice(0, takeCount);
}

/** LLM phân loại với nhận thức đầy đủ Database Schema và Snapshot lịch trình (Augmented Tool-Calling Parser).
 * LLM giữ toàn quyền nhận diện ngôn ngữ tự nhiên, hiểu ngữ cảnh hội thoại, lỗi gõ chính tả/telex và phân loại ý định.
 */
export async function classifyEditIntent(
  message: string,
  history: Array<{ role: string; content: string }> = [],
  itinerarySnapshot?: string
): Promise<EditAction> {
  const maxDaysMatch = itinerarySnapshot?.match(/THỜI LƯỢNG:\s*(\d+)\s*ngày/i);
  const maxDays = maxDaysMatch ? parseInt(maxDaysMatch[1], 10) : 3;

  try {
    const pendingContext = history.find((h) => h.role === "system")?.content;
    const recent = history
      .filter((h) => h.role !== "system")
      .slice(-4)
      .map((h) => `${h.role}: ${h.content}`).join("\n");
    const prompt = `Bạn là Trợ lý AI Chuyên gia Thiết kế Lịch trình Du lịch (Autonomous Itinerary Designer).
Nhiệm vụ: Phân tích yêu cầu của du khách từ bản tóm tắt lịch trình. Chỉ trả về tên hoạt động và ngày; máy chủ sẽ tự đối chiếu mã nội bộ.

QUY TẮC AN TOÀN TỐI THƯỢNG:
1. CÂU HỎI & TRA CỨU:
   - Nếu câu nói của du khách là CÂU HỎI, THẮC MẮC, HỎI KIẾN THỨC, HỎI VỀ CHI PHÍ HOẶC SO SÁNH GIÁ (VD: "cái nào đắt nhất", "quán nào rẻ nhất", "sun world đắt nhất chứ", "bà nà đắt nhất à", "nổi tiếng vì cái gì", "khoảng cách bao xa", "là sao", "thế nào", "tại sao"):
     -> BẮT BUỘC trả về tool "general_chat" với "action": "NONE", confidence: 1.0.
     -> TUYỆT ĐỐI KHÔNG ĐƯỢC gọi "propose_replace", "propose_remove" hay "propose_add".
2. CHỈ GỌI CÁC TOOL THAY ĐỔI khi du khách có ý định rõ ràng muốn chỉnh sửa (có từ ngữ hành động: đổi, thay, thế, chuyển, bỏ, xóa, thêm, ghé, tăng, bớt, đặt lại).
3. ĐIỀU CHỈNH NHIỀU THÔNG SỐ (Số người, số ngày, ngân sách):
   - Nếu du khách yêu cầu thay đổi cả số người VÀ số ngày (VD: "thêm 1 người và 1 ngày", "đổi thành 4 người và 3 ngày"):
     -> BẮT BUỘC gọi tool "propose_adjust_trip" và điền cả newPeople và newDays.
4. TÍNH TOÁN THEO SNAPSHOT:
   - "thêm 1 người" -> newPeople = SỐ NGƯỜI HIỆN TẠI + 1.
   - "thêm 1 ngày" -> newDays = THỜI LƯỢNG HIỆN TẠI + 1.
   - "thêm 1tr vào ngân sách" -> newBudgetVnd = HẠN MỨC NGÂN SÁCH HIỆN TẠI + 1000000.
   - Luôn trả về giá trị CUỐI CÙNG sau khi tính toán.

- VÍ DỤ PHÂN BIỆT:
- "cai nao mac nhat" hoặc "cái nào mắc nhất" hoặc "cai nao dat nhat" -> general_chat (câu hỏi thông tin/chi phí, TUYỆT ĐỐI KHÔNG bớt ngày hay thay hoạt động).
- "sao lúc đầu hỏi lại bị cắt ngày vạy" hoặc "là sao" hoặc "tại sao" -> general_chat (hỏi đáp/thắc mắc, TUYỆT ĐỐI KHÔNG bớt ngày).
- "sun world đắt nhất chứ" -> general_chat (câu hỏi xác nhận thông tin, TUYỆT ĐỐI KHÔNG gọi propose_replace).
- "nổi tiếng vì cái gì" -> general_chat.
- "thêm 1 người bớt 1 ngày" hoặc "thêm 1 người và 1 ngày" -> propose_adjust_trip với newPeople và newDays tương ứng.
- "Bớt cái đắt nhất đi" -> propose_remove với targetName là hoạt động đắt nhất trong lịch trình (tra cứu snapshot).
- "Thêm Chợ Đêm vào tối ngày cuối" -> propose_add với query "Chợ Đêm", ngày cuối.
- "Đổi lịch cho 3 người" -> propose_adjust_people với newPeople=3.
- "Thêm 1 người nữa" -> propose_adjust_people với newPeople = SỐ NGƯỜI HIỆN TẠI + 1.
- "Đặt ngân sách thành 9 triệu" -> propose_adjust_budget với newBudgetVnd=9000000.
- "Thêm 1tr vào ngân sách" -> propose_adjust_budget với newBudgetVnd = HẠN MỨC HIỆN TẠI + 1000000.
- "Thêm 1 ngày nữa" -> propose_change_duration với newDays = THỜI LƯỢNG HIỆN TẠI + 1.
- "Bỏ ngày 3", "Xóa ngày 3", "xoa ngay 3" -> propose_change_duration với targetDay=3, newDays = THỜI LƯỢNG HIỆN TẠI - 1 (TUYỆT ĐỐI KHÔNG dùng propose_remove).
- "Vẫn muốn thêm" hoặc "cứ thêm đi" -> propose_add với allowDuplicate=true.

═══ BỘ CÔNG CỤ (TOOLS) BẠN CÓ QUYỀN GỌI ═══
1. general_chat:
   Dùng khi tin nhắn là CÂU HỎI ("cái nào đắt nhất", "sun world đắt nhất chứ"), TƯ VẤN DU LỊCH, HỎI CHI PHÍ, HOẶC CÂU NÓI DỞ DANG CHƯA CÓ YÊU CẦU THAY ĐỔI.

2. propose_adjust_trip:
   Dùng khi du khách muốn điều chỉnh một hoặc NHIỀU thông số cùng lúc (số người, số ngày, hạn mức ngân sách), đặc biệt câu có cả "người" VÀ "ngày" (VD: "thêm 1 người và 1 ngày").
   - newPeople: SỐ NGƯỜI MỚI.
   - newDays: SỐ NGÀY MỚI.
   - targetDay: Ngày cụ thể muốn xóa (nếu có).
   - newBudgetVnd: HẠN MỨC NGÂN SÁCH MỚI (nếu có).
   - reason: Giải thích ngắn gọn.

3. propose_replace:
   Dùng khi người dùng muốn đổi/thay một hoạt động cụ thể (phải có từ: đổi, thay, thế, chuyển sang).
   - targetName: Tên hoạt động bị thay.
   - dayIndex: Ngày chứa hoạt động (1, 2, ...).
   - searchCriteria: category, query, excludeKeywords, preferredKeywords, tags, timeSlot, maxPriceVnd, minPriceVnd, isFree, minRating, nearPlaceName, maxDistanceKm, sortBy.
   - scope: "ALL_TRIP" | "SINGLE_SLOT".
   - reason: Giải thích ngắn gọn.
   - Với khách sạn/lưu trú: chỉ dùng scope="ALL_TRIP" khi khách nói rõ đổi cả chuyến/tất cả đêm; chỉ dùng "SINGLE_DAY" khi khách nêu rõ ngày. Nếu chưa rõ phạm vi, dùng general_chat để hỏi lại, tuyệt đối không tự chọn Ngày 1.

4. propose_add:
   Dùng khi người dùng muốn thêm một địa điểm/hoạt động mới vào lịch trình (phải có từ: thêm, add, ghé thêm).
   - dayIndex: Ngày muốn thêm vào.
   - searchCriteria: category, query, preferredKeywords, tags, timeSlot, maxPriceVnd, minPriceVnd, isFree, minRating, nearPlaceName, maxDistanceKm, sortBy.
   - allowDuplicate: boolean (khi khách kiên quyết thêm).
   - reason: Giải thích.

5. propose_remove:
   Dùng khi người dùng muốn bỏ bớt/xóa một hoạt động/địa điểm cụ thể khỏi lịch trình (KHÔNG dùng để xóa cả một ngày; nếu xóa cả ngày hãy dùng propose_change_duration).
   - targetName: Tên hoạt động.
   - dayIndex: Ngày chứa hoạt động.
   - reason: Lý do.

6. propose_reoptimize_route:
   Dùng khi người dùng muốn sắp xếp lại thứ tự các điểm theo cung đường ngắn nhất.
   - dayIndex: Số ngày (hoặc bỏ trống nếu toàn chuyến).

7. propose_adjust_time:
   Dùng khi chỉ đổi giờ của một hoạt động.
   - targetName, dayIndex, newTimeRange ("HH:mm - HH:mm").

8. propose_adjust_budget:
   CHỈ DÙNG KHI người dùng NÓI RÕ RÀNG muốn thay đổi HẠN MỨC NGÂN SÁCH VÀ có một CON SỐ ngân sách mới. Tuyệt đối không dùng tool này khi "đắt nhất/rẻ nhất" đang mô tả giá của khách sạn, quán ăn hoặc hoạt động.

9. propose_adjust_people:
   Dùng khi người dùng CHỈ yêu cầu đổi số người đi.

10. propose_change_duration:
    Dùng khi người dùng CHỈ yêu cầu thêm/bớt số ngày trong chuyến đi.
    - newDays: SỐ NGÀY MỚI.
    - targetDay: Ngày cụ thể muốn xóa (nếu có).

═══ QUYỀN THIẾT LẬP BỘ LỌC RETRIEVAL CỦA AGENT (searchCriteria) ═══
Agent tự do xây dựng các điều kiện lọc dựa trên nhu cầu của khách:
- Giá cả: "dưới 50k" -> maxPriceVnd: 50000; "dưới 100k" -> maxPriceVnd: 100000; "miễn phí" -> isFree: true.
- Vị trí/Khoảng cách: "gần Hồ Xuân Hương" -> nearPlaceName: "Hồ Xuân Hương"; "trong vòng 2km" -> maxDistanceKm: 2.
- Đánh giá: "trên 4 sao" / "đánh giá tốt" -> minRating: 4.0.
- Thẻ đặc trưng: tags: ["ẩm thực chay", "view hoàng hôn", "hải sản", "cà phê"...].
- Sắp xếp: "rẻ nhất" -> sortBy: "PRICE_ASC"; "gần nhất" -> sortBy: "DISTANCE_ASC"; "ngon/tốt nhất" -> sortBy: "RATING_DESC".

═══ QUY TẮC BẢO VỆ LỊCH TRÌNH (HỎI TƯ VẤN vs SỬA LỊCH) ═══
- CÂU HỎI TƯ VẤN, TÌM KIẾM, HỎI GIÁ (VD: "có quán ăn nào dưới 50k không", "gợi ý vài quán cafe view đẹp gần hồ", "ở đây có điểm nào miễn phí không", "quán nào rẻ nhất"):
  -> BẮT BUỘC gọi tool "general_chat" với "action": "NONE", kèm searchCriteria để tra cứu.
  -> TUYỆT ĐỐI KHÔNG ĐƯỢC gọi "propose_replace" hay "propose_add" (KHÔNG TỰ Ý SỬA LỊCH TRÌNH KHI KHÁCH CHỈ HỎI TƯ VẤN).
- CHỈ GỌI "propose_replace" hoặc "propose_add" khi khách CÓ TỪ KHÓA HÀNH ĐỘNG RÕ RÀNG: "thay", "đổi", "thêm vào", "ghé thêm vào ngày X", "chuyển sang".
- Ví dụ bắt buộc: "thay khách sạn hiện tại bằng khách sạn đắt nhất" → propose_replace, category HOTEL, searchCriteria.sortBy PRICE_DESC; KHÔNG phải propose_adjust_budget. "tìm khách sạn đắt nhất để thay vào" → general_chat, category HOTEL, sortBy PRICE_DESC.

═══ NGUYÊN TẮC GIẢI MÃ Ý ĐỊNH VÀ THỜI GIAN ═══
- TRUY VẤN VỊ TRÍ & CHI PHÍ TƯƠNG ĐỐI:
  + "cái nào đắt nhất", "quán nào rẻ nhất", "điểm nào tốn kém nhất": BẮT BUỘC gọi tool "general_chat" để trả lời bằng văn bản cho du khách, TUYỆT ĐỐI KHÔNG gọi propose_replace hay propose_remove.
  + "bớt/xóa hoạt động chi phí cao nhất" hoặc "bỏ cái đắt nhất": Tra cứu trong [ẢNH CHỤP LỊCH TRÌNH THỰC TẾ HIỆN TẠI], tìm hoạt động có giá cao nhất, gán targetName là tên hoạt động đó, dayIndex tương ứng, và gọi tool "propose_remove".
  + "thay/đổi cái đắt nhất" hoặc "thay hoạt động đắt nhất / chi phí cao nhất": Tra cứu trong [ẢNH CHỤP LỊCH TRÌNH THỰC TẾ HIỆN TẠI] hoặc tin nhắn ngay trước đó của Trợ lý, tìm hoạt động có chi phí cao nhất thực tế (VD: "Lẩu Gà Lá É Tao Ngộ"), gán targetName là TÊN HOẠT ĐỘNG ĐÓ (TUYỆT ĐỐI KHÔNG chọn các quán cafe rẻ hơn như "Cà Phê Vườn Thương"), dayIndex tương ứng, và gọi tool "propose_replace".
  + "thay/tìm khách sạn nào đắt hơn / cao cấp hơn / sang hơn thay đi": BẮT BUỘC gọi tool "propose_replace" với category = "HOTEL", searchCriteria.sortBy = "PRICE_DESC" (TUYỆT ĐỐI KHÔNG dùng PRICE_ASC và KHÔNG dùng general_chat nếu khách bảo "thay đi").
  + "thay bằng cái đầu tiên" / "cái số 1" / "cái thứ 2": Tra cứu danh sách đánh số (1., 2., 3.) trong tin nhắn liền trước của Trợ lý để lấy tên địa điểm tương ứng làm searchCriteria.query, và gán đúng targetName (nếu danh sách là khách sạn thì targetName là khách sạn hiện tại, category = "HOTEL").
  + "thay bằng nó đi" hoặc "thay bằng cái đó đi": "nó" ở đây chính là địa điểm MỚI mà Trợ lý vừa gợi ý trong tin nhắn ngay trước đó (VD: "Lẩu Bò Ba Toa Quán Gỗ"). Tra cứu tên quán được gợi ý làm query trong searchCriteria, lấy hoạt động bị thay trong lịch trình (VD: "Lẩu Gà Lá É Tao Ngộ") làm targetName, dayIndex tương ứng, và gọi tool "propose_replace".
  + "xóa hoạt động đầu ngày 1" hoặc "bỏ điểm đầu tiên": Tra cứu trong [ẢNH CHỤP LỊCH TRÌNH THỰC TẾ HIỆN TẠI], tìm hoạt động đầu tiên của Ngày 1, gán targetName là tên hoạt động đó, dayIndex = 1, và gọi tool "propose_remove".
  + "thêm X vào đêm/ngày Y": Nếu câu nói có từ "thêm" / "add" / "ghé thêm", BẮT BUỘC gọi tool "propose_add", TUYỆT ĐỐI KHÔNG tự ý gọi "propose_replace" làm mất hoạt động hiện có của khách.
  + "chợ đêm": category BẮT BUỘC là "ATTRACTION" hoặc "ACTIVITY", TUYỆT ĐỐI KHÔNG gán "RESTAURANT".
  + Thay quán cà phê: Nếu hoạt động bị thay là quán cà phê, quán thay thế BẮT BUỘC phải là cà phê hoặc điểm ngắm cảnh, KHÔNG được thay bằng lẩu/nướng.
  + GIẢI MÃ ĐẠI TỪ CHỈ ĐỊNH ("thay nó", "đổi nó", "bỏ nó", "bớt nó", "thay quán đó", "quán đó", "cái đó"):
    Khi du khách dùng từ "nó" hoặc "quán đó" (VD: "thay nó bằng cái rẻ hơn", "đổi nó đi"):
    -> "nó" chính là địa điểm/hoạt động vừa được nhắc đến trong tin nhắn ngay trước đó của Trợ lý hoặc câu hỏi trước của khách (VD: Nếu vừa nói "Hoạt động đắt nhất là Lẩu Gà Lá É Tao Ngộ...", khách nói "thay nó bằng cái rẻ hơn", thì "nó" = "Lẩu Gà Lá É Tao Ngộ").
    -> BẮT BUỘC tra cứu [ẢNH CHỤP LỊCH TRÌNH THỰC TẾ HIỆN TẠI] và [LỊCH SỬ HỘI THOẠI] để gán targetName là TÊN ĐỊA ĐIỂM CỤ THỂ ĐÓ (VD: targetName = "Lẩu Gà Lá É Tao Ngộ", dayIndex = 3), TUYỆT ĐỐI KHÔNG gán targetName là "nó" hay "quán đó".
  + "à thôi thay nó bằng cái khác đi" hoặc "hơi đắt cái nào rẻ hơn đi": Đây là phản hồi tiếp nối cho [ĐỀ XUẤT ĐANG CHỜ], BẮT BUỘC đặt usePendingTarget = true, gọi tool "propose_replace" với query = "rẻ hơn" hoặc "quán khác".
  + Phản hồi tiếp nối gợi ý của Trợ lý ("đổi đi", "thay đi", "diu thành cái đó đi", "đổi thành cái đó", "lấy cái đó", "chọn quán đó", "chuyển sang cái đó"): Tra cứu tin nhắn gần nhất của Trợ lý trong [LỊCH SỬ HỘI THOẠI], lấy tên hoạt động được gợi ý thay thế làm query trong searchCriteria, lấy tên hoạt động bị thay trong lịch trình làm targetName, dayIndex tương ứng, và BẮT BUỘC gọi tool "propose_replace".
- Khi du khách chỉ nói mốc thời gian dở dang mà chưa nêu địa điểm/hoạt động cụ thể -> BẮT BUỘC gọi tool "general_chat".
- "ngày cuối" / "hôm cuối" / "đêm cuối" / "ngày về" -> dayIndex = ${maxDays}.
- "ngày đầu" / "hôm đầu" -> dayIndex = 1.
- "đêm" / "tối" -> timeSlot = "NIGHT" hoặc "EVENING".
- "trưa" -> timeSlot = "NOON".
- "sáng" -> timeSlot = "MORNING".
- "chiều" -> timeSlot = "AFTERNOON".
- TUYỆT ĐỐI KHÔNG sao chép ví dụ trong prompt để tự bịa thêm thông tin mà du khách chưa nói.

═══ ẢNH CHỤP LỊCH TRÌNH THỰC TẾ HIỆN TẠI (CURRENT ITINERARY) ═══
${itinerarySnapshot || "(Chưa có dữ liệu lịch trình)"}

═══ LỊCH SỬ HỘI THOẠI ═══
${recent || "(không)"}

═══ ĐỀ XUẤT ĐANG CHỜ ═══
${pendingContext || "(không có)"}

Câu nói của du khách: "${message}"

CHỈ trả về JSON biểu diễn lệnh Tool Call:
{
  "tool": "propose_adjust_trip" | "propose_replace" | "propose_add" | "propose_remove" | "propose_reoptimize_route" | "propose_adjust_time" | "propose_adjust_budget" | "propose_adjust_people" | "propose_change_duration" | "general_chat",
  "targetItemId"?: string,
  "targetName"?: string,
  "dayIndex"?: number,
  "targetDay"?: number,
  "searchCriteria"?: {
    "category"?: "HOTEL" | "RESTAURANT" | "ATTRACTION" | "ACTIVITY",
    "query"?: string,
    "excludeKeywords"?: string[],
    "preferredKeywords"?: string[],
    "tags"?: string[],
    "maxPriceVnd"?: number,
    "minPriceVnd"?: number,
    "isFree"?: boolean,
    "minRating"?: number,
    "nearPlaceName"?: string,
    "maxDistanceKm"?: number,
    "timeSlot"?: "MORNING" | "NOON" | "AFTERNOON" | "EVENING" | "NIGHT",
    "sortBy"?: "PRICE_ASC" | "PRICE_DESC" | "RATING_DESC" | "DISTANCE_ASC"
  },
  "scope"?: "ALL_TRIP" | "SINGLE_DAY" | "SINGLE_SLOT",
  "newBudgetVnd"?: number,
  "newTimeRange"?: string,
  "newPeople"?: number,
  "newDays"?: number,
  "allowDuplicate"?: boolean,
  "confidence": number,
  "clarificationQuestion"?: string,
  "usePendingTarget"?: boolean,
  "reason"?: string
}`;

    // Parser chỉ cần một JSON nhỏ; giới hạn output giúp Qwen 3B phản hồi nhanh,
    // trong khi toàn bộ phần hiểu ngữ cảnh vẫn do LLM quyết định.
    const raw = await callLLMForJSON<any>(prompt, { maxTokens: 420, temperature: 0.1 });
    const allowedCats: PlaceCategory[] = ["HOTEL", "RESTAURANT", "ATTRACTION", "ACTIVITY"];

    if (typeof raw?.confidence === "number" && raw.confidence < 0.75) {
      return {
        action: "NONE",
        confidence: raw.confidence,
        clarificationQuestion: typeof raw.clarificationQuestion === "string"
          ? raw.clarificationQuestion
          : "Mình chưa chắc bạn muốn chỉnh hoạt động nào. Bạn nói rõ tên hoạt động và ngày giúp mình nhé.",
      };
    }

    // 1. Phân giải Tool Call do LLM nhận diện toàn quyền
    if (raw && typeof raw.tool === "string") {

      // Xử lý composite adjustment khi có nhiều thông số thay đổi cùng lúc (VD: số người + số ngày)
      const hasBothPeopleAndDays = typeof raw.newPeople === "number" && typeof raw.newDays === "number";
      if (raw.tool === "propose_adjust_trip" || hasBothPeopleAndDays) {
        return {
          action: "COMPOSITE",
          newPeople: typeof raw.newPeople === "number" ? raw.newPeople : undefined,
          newDays: typeof raw.newDays === "number" ? raw.newDays : undefined,
          targetDay: typeof raw.targetDay === "number" ? raw.targetDay : undefined,
          newBudgetVnd: typeof raw.newBudgetVnd === "number" ? raw.newBudgetVnd : undefined,
          confidence: typeof raw.confidence === "number" ? raw.confidence : undefined,
          reason: typeof raw.reason === "string" ? raw.reason : undefined,
        };
      }

      if (raw.tool === "propose_replace") {
        const criteria = parseSearchCriteria(raw.searchCriteria, message);
        const cat = allowedCats.includes(criteria.category as any) ? criteria.category : undefined;
        const targetText = String(raw.targetName || raw.target || "").trim();
        const targetNormForMode = normalized(targetText);
        const isGenericTarget =
          !targetText ||
          /^(bat ky|bat cu|cai nao|cho nao|dai|mon khac|quan khac|quan an|nha hang|bua sang|bua trua|bua toi|an sang|an trua|an toi|khach san|diem tham quan|hoat dong)$/.test(
            targetNormForMode
          );
        return {
          action: "REPLACE",
          targetItemId: typeof raw.targetItemId === "string" ? raw.targetItemId : undefined,
          target: targetText || "bất kỳ",
          targetCategory: cat,
          replacement: criteria.query || raw.replacement || "món khác",
          replacementCategory: cat,
          replacementTags: criteria.tags || (Array.isArray(raw.searchCriteria?.preferredKeywords) ? raw.searchCriteria.preferredKeywords.map(String) : undefined),
          excludeKeywords: criteria.excludeKeywords || (Array.isArray(raw.searchCriteria?.excludeKeywords) ? raw.searchCriteria.excludeKeywords.map(String) : undefined),
          dayIndex: typeof raw.dayIndex === "number" ? raw.dayIndex : undefined,
          timeSlot: ["MORNING", "NOON", "AFTERNOON", "EVENING", "NIGHT"].includes(criteria.timeSlot as any) ? criteria.timeSlot : undefined,
          scope: ["ALL_TRIP", "SINGLE_DAY", "SINGLE_SLOT"].includes(raw.scope) ? raw.scope : undefined,
          reason: typeof raw.reason === "string" ? raw.reason : undefined,
          usePendingTarget: raw.usePendingTarget === true,
          targetSelectionMode: raw.targetItemId || !isGenericTarget ? "specific" : "any_compatible",
          searchCriteria: criteria,
        };
      }
      if (raw.tool === "propose_add") {
        const criteria = parseSearchCriteria(raw.searchCriteria, message);
        const cat = allowedCats.includes(criteria.category as any) ? criteria.category : undefined;
        return {
          action: "ADD",
          target: criteria.query || raw.target || stripActionWords(message),
          replacementCategory: cat,
          replacementTags: criteria.tags || (Array.isArray(raw.searchCriteria?.preferredKeywords) ? raw.searchCriteria.preferredKeywords.map(String) : undefined),
          excludeKeywords: criteria.excludeKeywords || (Array.isArray(raw.searchCriteria?.excludeKeywords) ? raw.searchCriteria.excludeKeywords.map(String) : undefined),
          dayIndex: typeof raw.dayIndex === "number" ? raw.dayIndex : undefined,
          timeSlot: ["MORNING", "NOON", "AFTERNOON", "EVENING", "NIGHT"].includes(criteria.timeSlot as any) ? criteria.timeSlot : undefined,
          allowDuplicate: raw.allowDuplicate === true,
          reason: typeof raw.reason === "string" ? raw.reason : undefined,
          usePendingTarget: raw.usePendingTarget === true,
          searchCriteria: criteria,
        };
      }
      if (raw.tool === "propose_remove") {
        const rawTarget = String(raw.targetName || raw.target || "").trim();
        const dayOnlyMatch = normalized(rawTarget).match(/^ngay\s*(\d{1,2})$/);
        if (dayOnlyMatch) {
          return {
            action: "ADJUST_DAYS",
            targetDay: parseInt(dayOnlyMatch[1], 10),
            reason: typeof raw.reason === "string" ? raw.reason : undefined,
          };
        }
        return {
          action: "REMOVE",
          targetItemId: typeof raw.targetItemId === "string" ? raw.targetItemId : undefined,
          target: rawTarget || stripActionWords(message),
          dayIndex: typeof raw.dayIndex === "number" ? raw.dayIndex : undefined,
          reason: typeof raw.reason === "string" ? raw.reason : undefined,
          usePendingTarget: raw.usePendingTarget === true,
        };
      }
      if (raw.tool === "propose_reoptimize_route") {
        return {
          action: "REOPTIMIZE_ROUTE",
          dayIndex: typeof raw.dayIndex === "number" ? raw.dayIndex : undefined,
          reason: typeof raw.reason === "string" ? raw.reason : undefined,
          usePendingTarget: raw.usePendingTarget === true,
        };
      }
      if (raw.tool === "propose_adjust_time") {
        return {
          action: "ADJUST_TIME",
          targetItemId: typeof raw.targetItemId === "string" ? raw.targetItemId : undefined,
          target: typeof raw.targetName === "string" ? raw.targetName : undefined,
          dayIndex: typeof raw.dayIndex === "number" ? raw.dayIndex : undefined,
          newTimeRange: typeof raw.newTimeRange === "string" ? raw.newTimeRange : undefined,
          confidence: typeof raw.confidence === "number" ? raw.confidence : undefined,
          usePendingTarget: raw.usePendingTarget === true,
        };
      }
      if (raw.tool === "propose_adjust_people") {
        if (typeof raw.newDays === "number") {
          return {
            action: "COMPOSITE",
            newPeople: raw.newPeople,
            newDays: raw.newDays,
            confidence: typeof raw.confidence === "number" ? raw.confidence : undefined,
          };
        }
        return {
          action: "ADJUST_PEOPLE",
          newPeople: typeof raw.newPeople === "number" ? raw.newPeople : undefined,
          confidence: typeof raw.confidence === "number" ? raw.confidence : undefined,
        };
      }
      if (raw.tool === "propose_change_duration") {
        if (typeof raw.newPeople === "number") {
          return {
            action: "COMPOSITE",
            newPeople: raw.newPeople,
            newDays: raw.newDays,
            targetDay: typeof raw.targetDay === "number" ? raw.targetDay : undefined,
            confidence: typeof raw.confidence === "number" ? raw.confidence : undefined,
            reason: typeof raw.reason === "string" ? raw.reason : undefined,
          };
        }
        return {
          action: "ADJUST_DAYS",
          newDays: typeof raw.newDays === "number" ? raw.newDays : undefined,
          targetDay: typeof raw.targetDay === "number" ? raw.targetDay : undefined,
          confidence: typeof raw.confidence === "number" ? raw.confidence : undefined,
          reason: typeof raw.reason === "string" ? raw.reason : undefined,
        };
      }
      if (raw.tool === "propose_adjust_budget") {
        return {
          action: "ADJUST_BUDGET",
          newBudgetVnd: typeof raw.newBudgetVnd === "number" ? raw.newBudgetVnd : undefined,
          reason: typeof raw.reason === "string" ? raw.reason : undefined,
          usePendingTarget: raw.usePendingTarget === true,
        };
      }
      if (raw.tool === "general_chat") {
        const criteria = parseSearchCriteria(raw.searchCriteria, message);
        return {
          action: "NONE",
          confidence: typeof raw.confidence === "number" ? raw.confidence : 1.0,
          clarificationQuestion: undefined, // general_chat phải chuyển sang chatWithContext để trò chuyện / giải thích theo đúng ngữ cảnh
          usePendingTarget: raw.usePendingTarget === true,
          searchCriteria: criteria,
          reason: typeof raw.reason === "string" ? raw.reason : undefined,
        };
      }
    }

    // 2. Fallback cấu trúc Action nếu LLM trả về format cũ
    const allowed: EditActionType[] = ["ADD", "REMOVE", "REPLACE", "ADJUST_TIME", "ADJUST_PEOPLE", "ADJUST_DAYS", "REOPTIMIZE_ROUTE", "ADJUST_BUDGET", "COMPOSITE", "NONE"];
    if (raw && allowed.includes(raw.action)) {
      return {
        action: raw.action,
        targetItemId: typeof raw.targetItemId === "string" ? raw.targetItemId : undefined,
        target: typeof raw.target === "string" ? raw.target : undefined,
        targetCategory: allowedCats.includes(raw.targetCategory) ? raw.targetCategory : undefined,
        replacement: typeof raw.replacement === "string" ? raw.replacement : undefined,
        replacementCategory: allowedCats.includes(raw.replacementCategory) ? raw.replacementCategory : undefined,
        replacementTags: Array.isArray(raw.replacementTags) ? raw.replacementTags.map(String) : undefined,
        excludeKeywords: Array.isArray(raw.excludeKeywords) ? raw.excludeKeywords.map(String) : undefined,
        dayIndex: typeof raw.dayIndex === "number" ? raw.dayIndex : undefined,
        timeSlot: ["MORNING", "NOON", "AFTERNOON", "EVENING", "NIGHT"].includes(raw.timeSlot) ? raw.timeSlot : undefined,
        scope: ["ALL_TRIP", "SINGLE_DAY", "SINGLE_SLOT"].includes(raw.scope) ? raw.scope : undefined,
        newBudgetVnd: typeof raw.newBudgetVnd === "number" ? raw.newBudgetVnd : undefined,
        newTimeRange: typeof raw.newTimeRange === "string" ? raw.newTimeRange : undefined,
        newPeople: typeof raw.newPeople === "number" ? raw.newPeople : undefined,
        newDays: typeof raw.newDays === "number" ? raw.newDays : undefined,
        targetDay: typeof raw.targetDay === "number" ? raw.targetDay : undefined,
        targetSelectionMode: ["specific", "any_compatible", "user_select"].includes(raw.targetSelectionMode) ? raw.targetSelectionMode : undefined,
        reason: typeof raw.reason === "string" ? raw.reason : undefined,
        confidence: typeof raw.confidence === "number" ? raw.confidence : undefined,
        usePendingTarget: raw.usePendingTarget === true,
      };
    }
  } catch (err: any) {
    console.warn("[parseEditCommand] Lỗi phân tích yêu cầu:", err?.message || err);
    return { action: "NONE", clarificationQuestion: "Mình chưa thể phân tích yêu cầu lúc này. Bạn thử lại sau ít phút nhé." };
  }
  return { action: "NONE" };
}

/** Bỏ các từ chỉ hành động/chỉ số ngày còn lại trong target. */
function stripActionWords(message: string): string {
  let norm = normalized(message);
  norm = norm
    .replace(/\b(them|add|bo them|ghe them|bot|bo|xoa|huy|remove|delete|doi|thay|replace|thanh|sang|hoat dong|dia diem|diem|quan|ngay\s*\d{1,2}|de|xu ly|kho)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return norm;
}

const VIETNAMESE_STOP_WORDS = new Set([
  "cai", "con", "do", "nay", "kia", "ay", "thoi", "gium", "giup", "ho", "di", "nhe", "nao", "cho", "cung", "duoc", "cungt"
]);

/** So khớp target với danh sách: chứa token (word) hoặc cụm từ con sau chuẩn hóa. */
function scoreMatch(haystackTokens: string[], targetNorm: string): number {
  if (!targetNorm) return 0;
  const haystack = haystackTokens.join(" ").toLowerCase();
  const rawTarget = targetNorm.toLowerCase().trim();

  // 1. So khớp trực tiếp chuỗi: nếu tên địa điểm chứa nguyên cụm tìm kiếm (VD: "la e" trong "lau ga la e")
  if (haystack.includes(rawTarget) || rawTarget.includes(haystack)) {
    return 1.0;
  }

  // 2. Lọc bỏ các từ đệm thông thường trong tiếng Việt
  const allTokens = rawTarget.split(/\s+/).filter(Boolean);
  const meaningfulTokens = allTokens.filter((t) => !VIETNAMESE_STOP_WORDS.has(t));
  const tokensToMatch = meaningfulTokens.length > 0 ? meaningfulTokens : allTokens;

  // So khớp cụm từ sau khi bỏ từ đệm (VD: "cai la e do" -> "la e" nằm trọn trong "lau ga la e tao ngo")
  const cleanTarget = tokensToMatch.join(" ");
  if (cleanTarget.length >= 2 && (haystack.includes(cleanTarget) || cleanTarget.includes(haystack))) {
    return 1.0;
  }

  // 3. Đếm số lượng từ có ý nghĩa xuất hiện trong tên địa điểm
  let hits = 0;
  for (const t of tokensToMatch) {
    if (haystackTokens.some((h) => h === t || (h.length >= 2 && t.length >= 2 && (h.includes(t) || t.includes(h))))) {
      hits++;
    }
  }

  return tokensToMatch.length > 0 ? hits / tokensToMatch.length : 0;
}


const GENERIC_REPLACE_WORDS = new Set([
  "khac", "quan", "diem", "mon", "bat", "ky", "nua", "nao", "dia", "di", "them"
]);

/** Kiểm tra 2 địa điểm có cùng món ăn đặc trưng hoặc cùng thương hiệu/chi nhánh không */
function isSameDishOrBrand(candName: string, candidateName: string): boolean {
  const clean = (s: string) =>
    normalized(s)
      .replace(/\b(quan|tiem|nha hang|am thuc|chinh goc|da lat|chi nhanh|original|dac san|\d+)\b/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  const n1 = clean(candName);
  const n2 = clean(candidateName);
  if (!n1 || !n2) return false;
  if (n1 === n2 || n1.includes(n2) || n2.includes(n1)) return true;

  // Trùng cụm món đặc trưng: vd "lau ga la e", "lau bo", "banh can", "banh mi xiu mai", "nem nuong"
  const dishKeywords = [
    "lau ga la e", "ga la e", "lau bo", "banh can", "banh mi xiu mai",
    "nem nuong", "nuong ngoi", "lau muc", "kem bo", "banh uot long ga",
    "cafe", "ca phe", "tra sua", "com tam", "bun bo"
  ];
  for (const dk of dishKeywords) {
    if (n1.includes(dk) && n2.includes(dk)) return true;
  }

  // Jaccard similarity trên tokens có ý nghĩa
  const tok1 = n1.split(/\s+/).filter((t) => t.length >= 2);
  const tok2 = n2.split(/\s+/).filter((t) => t.length >= 2);
  const hits = tok1.filter((t) => tok2.includes(t));
  if (tok1.length >= 2 && hits.length >= Math.min(tok1.length, 2)) return true;

  return false;
}

interface TripItemRow {
  id: string;
  order: number;
  startTime: string | null;
  estimatedCostVnd: number | null;
  title: string | null;
  description: string | null;
  category: string | null;
  includedInPackage: boolean;
  placeId: string | null;
  place: {
    id: string;
    name: string;
    category: string;
    address: string | null;
    avgPriceVnd: number | null;
    latitude: number | null;
    longitude: number | null;
  } | null;
}

export const tripInclude = {
  itineraryDays: {
    orderBy: { dayIndex: "asc" as const },
    include: {
      items: {
        orderBy: { order: "asc" as const },
        include: {
          place: {
            select: {
              id: true,
              name: true,
              category: true,
              address: true,
              avgPriceVnd: true,
              latitude: true,
              longitude: true,
            },
          },
        },
      },
    },
  },
};

/** Lấy chi phí thực tế của một hoạt động (kết hợp cả estimatedCostVnd trên item và avgPriceVnd/entryFee trên Place liên kết). */
export function getItemCost(it: any): number {
  if (!it || it.includedInPackage) return 0;
  const direct = typeof it.estimatedCostVnd === "number" ? it.estimatedCostVnd : 0;
  if (direct > 0) return direct;
  return (it.place?.avgPriceVnd && it.place.avgPriceVnd > 0 ? it.place.avgPriceVnd : (it.place?.entryFee ?? 0));
}

/**
 * Tạo bản chụp cô đọng (Snapshot) của toàn bộ lịch trình
 * để truyền cho Tool-Calling Agent nhìn thấy trực tiếp.
 */
export function formatItinerarySnapshot(trip: any): string {
  if (!trip || !trip.itineraryDays?.length) return "(Chưa có dữ liệu lịch trình)";
  const lines: string[] = [];
  lines.push(`THÀNH PHỐ: ${trip.city || "Đà Lạt"} | THỜI LƯỢNG: ${trip.days || trip.itineraryDays.length} ngày | SỐ NGƯỜI: ${trip.people || 2} người`);
  const currentCap = trip.budgetCapVnd || trip.totalBudgetVnd;
  const totalCost = trip.itineraryDays.reduce(
    (s: number, d: any) => s + (d.items?.length ? d.items.reduce((ds: number, it: any) => ds + getItemCost(it), 0) : (d.estimatedCostVnd || 0)),
    0
  );
  lines.push(`HẠN MỨC NGÂN SÁCH HIỆN TẠI: ${currentCap ? currentCap.toLocaleString() + "đ" : "chưa đặt"} | TỔNG CHI PHÍ ƯỚC TÍNH: ${totalCost.toLocaleString()}đ`);

  for (const day of trip.itineraryDays) {
    lines.push(`\n[NGÀY ${day.dayIndex}]`);
    if (!day.items?.length) {
      lines.push("  (Chưa có hoạt động nào)");
      continue;
    }
    for (const it of day.items) {
      const pName = it.title || it.place?.name || "Hoạt động";
      const cat = it.category || it.place?.category || "ACTIVITY";
      const time = it.startTime || "--:--";
      const costVnd = getItemCost(it);
      const cost = it.includedInPackage
        ? "đã bao gồm"
        : costVnd > 0
        ? `${costVnd.toLocaleString()}đ`
        : "miễn phí";
      lines.push(`  - [ID: ${it.id}] [${cat}] ${time} : ${pName} (~${cost})`);
    }
  }
  return lines.join("\n");
}

function itemName(item: TripItemRow): string {
  return item.title || item.place?.name || "";
}

/**
 * Tool retrieval thứ hai: LLM chỉ được chọn ID trong candidates do backend trả.
 * Không trả ID lịch trình, địa chỉ hay dữ liệu nhạy cảm sang model.
 */
async function chooseRetrievedPlace(
  request: string,
  candidates: Array<{ id: string; name: string; category: string; avgPriceVnd: number | null; rating: number | null; tags?: string[] | null }>,
  constraints: { mustBeCheaperThan?: number; originalName?: string }
): Promise<string | null> {
  if (!candidates.length) return null;
  const shortlist = [...candidates]
    .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || (a.avgPriceVnd ?? Infinity) - (b.avgPriceVnd ?? Infinity))
    .slice(0, 8)
    .map((place) => ({ id: place.id, name: place.name, category: place.category, priceVnd: place.avgPriceVnd, rating: place.rating, tags: place.tags || [] }));
  try {
    const result = await callLLMForJSON<{ placeId?: string }>(`Chọn đúng MỘT địa điểm phù hợp nhất cho yêu cầu du lịch.
Yêu cầu: ${request}
Ràng buộc: ${constraints.mustBeCheaperThan ? `phải rẻ hơn ${constraints.mustBeCheaperThan}đ` : "không có"}${constraints.originalName ? `; thay cho ${constraints.originalName}` : ""}.
Chỉ được chọn placeId xuất hiện trong CANDIDATES. Không được bịa ID hay địa điểm.
CANDIDATES: ${JSON.stringify(shortlist)}
Trả JSON duy nhất: {"placeId":"..."}.`, { maxTokens: 120, temperature: 0.1 });
    return shortlist.some((place) => place.id === result.placeId) ? result.placeId! : null;
  } catch {
    return null;
  }
}

/** Ghi lại order liên tục 0..n-1 cho 1 ngày. */
async function reindexDay(dayId: string, items: TripItemRow[]): Promise<void> {
  await prisma.$transaction(
    items.map((it, idx) =>
      prisma.itineraryItem.update({ where: { id: it.id }, data: { order: idx } })
    )
  );
  void dayId;
}

/** Tính lại estimatedCostVnd của từng ngày + trả về map. */
async function recomputeDayCosts(tripId: string): Promise<void> {
  const days = await prisma.itineraryDay.findMany({
    where: { itineraryId: tripId },
    include: { items: true },
  });
  await prisma.$transaction(
    days.map((d) => {
      const cost = d.items.reduce(
        (s, it) => s + (it.includedInPackage ? 0 : it.estimatedCostVnd || 0),
        0
      );
      return prisma.itineraryDay.update({ where: { id: d.id }, data: { estimatedCostVnd: cost } });
    })
  );
}

export interface ApplyResult {
  ok: boolean;
  message: string;
  applied: EditAction | null;
}

/**
 * Thực thi 1 EditAction trên trip (đã verify quyền ở controller).
 * Mọi thay đổi ghi DB ngay — không gọi LLM.
 */
/** Chuẩn hóa số ngày mới khi người dùng chỉ định xóa một ngày cụ thể (VD: xóa ngày 3 -> luôn là currentDays - 1). */
function resolveAdjustedDaysCount(
  actionNewDays: number | undefined,
  targetDay: number | undefined,
  currentDays: number
): number | undefined {
  if (targetDay && currentDays > 1) {
    return currentDays - 1;
  }
  return actionNewDays;
}

export async function applyItineraryEdit(
  tripId: string,
  action: EditAction,
  originalMessage: string,
  history: Array<{ role: string; content: string }> = []
): Promise<ApplyResult> {
  const trip = await prisma.itinerary.findUnique({
    where: { id: tripId },
    include: tripInclude,
  });
  if (!trip) return { ok: false, message: "Không tìm thấy lịch trình.", applied: null };

  const allItems: Array<TripItemRow & { dayId: string; dayIndex: number }> = trip.itineraryDays.flatMap(
    (d) => d.items.map((it) => ({ ...it, dayId: d.id, dayIndex: d.dayIndex }))
  );

  switch (action.action) {
    case "COMPOSITE": {
      const parts: string[] = [];
      if (action.newPeople && action.newPeople > 0) {
        await prisma.itinerary.update({ where: { id: tripId }, data: { people: action.newPeople } });
        parts.push(`đổi số người thành ${action.newPeople} người`);
      }
      if (action.newBudgetVnd && action.newBudgetVnd > 0) {
        await prisma.itinerary.update({ where: { id: tripId }, data: { budgetCapVnd: action.newBudgetVnd } });
        parts.push(`hạn mức ngân sách ${action.newBudgetVnd.toLocaleString()}đ`);
      }
      if (action.newDays && action.newDays > 0 && action.newDays !== trip.itineraryDays.length) {
        const daysResult = await applyItineraryEdit(tripId, { ...action, action: "ADJUST_DAYS" }, originalMessage);
        if (daysResult.ok) {
          parts.push(daysResult.message.replace(/^Đã\s+/i, ""));
        }
      }
      return {
        ok: true,
        message: parts.length > 0 ? `Đã cập nhật: ${parts.join("; ")}.` : "Đã cập nhật các thay đổi.",
        applied: action,
      };
    }

    case "ADJUST_PEOPLE": {
      const people = action.newPeople;
      if (!people) return { ok: false, message: "Mình chưa đọc được số người mới. Ví dụ: \"đổi thành 3 người\".", applied: null };
      await prisma.itinerary.update({ where: { id: tripId }, data: { people } });
      return { ok: true, message: `Đã đổi số người tham gia thành ${people} người. Bạn có thể yêu cầu mình tính lại ngân sách theo số người mới.`, applied: { ...action, newPeople: people } };
    }

    case "ADJUST_DAYS": {
      const currentDays = trip.itineraryDays.length;
      const newDays = resolveAdjustedDaysCount(action.newDays, action.targetDay, currentDays);
      if (!newDays || newDays < 1) return { ok: false, message: "Mình chưa đọc được số ngày mới. Ví dụ: \"đổi thành 3 ngày 2 đêm\".", applied: null };
      if (newDays > 14) return { ok: false, message: "Hệ thống hỗ trợ tối đa 14 ngày cho mỗi chuyến đi.", applied: null };

      const maxExistingIdx = Math.max(...trip.itineraryDays.map((d) => d.dayIndex), 0);

      if (newDays > currentDays) {
        // THÊM NGÀY: Tạo ItineraryDay mới + điền hoạt động tham khảo từ DB (tránh trùng lặp tên & thương hiệu)
        const usedPlaceIds = new Set(allItems.map((i) => i.placeId).filter(Boolean));
        const usedPlaceNames = new Set(
          allItems
            .filter((i) => (i.category || i.place?.category) !== "HOTEL" && !i.includedInPackage)
            .map((i) => normalized(i.title || i.place?.name || ""))
            .filter(Boolean)
        );

        for (let i = currentDays + 1; i <= newDays; i++) {
          const dayIdx = maxExistingIdx + (i - currentDays);
          const newDay = await prisma.itineraryDay.create({
            data: { itineraryId: tripId, dayIndex: dayIdx, estimatedCostVnd: 0 },
          });

          // Các hoạt động gợi ý tham khảo cho ngày mới (chỉ lấy điểm ẩm thực và tham quan vừa tiền)
          const slots: Array<{ category: any; timeLabel: string; startTime: string }> = [
            { category: "RESTAURANT", timeLabel: "Ăn sáng", startTime: "08:00 - 09:00" },
            { category: { in: ["ATTRACTION", "ACTIVITY"] }, timeLabel: "Tham quan", startTime: "09:30 - 11:30" },
            { category: "RESTAURANT", timeLabel: "Ăn trưa", startTime: "12:00 - 13:30" },
            { category: { in: ["ATTRACTION", "ACTIVITY"] }, timeLabel: "Trải nghiệm", startTime: "14:30 - 17:00" },
            { category: "RESTAURANT", timeLabel: "Ăn tối", startTime: "18:30 - 20:00" },
          ];

          let order = 0;
          let dayCost = 0;
          for (const slot of slots) {
            const places = await prisma.place.findMany({
              where: {
                city: trip.city,
                category: slot.category,
                id: { notIn: [...usedPlaceIds] as string[] },
                ...(slot.category === "RESTAURANT" ? { avgPriceVnd: { lte: 200000 } } : { avgPriceVnd: { lte: 300000 } }),
              },
              orderBy: [{ rating: "desc" }, { avgPriceVnd: "asc" }],
              take: 10,
            });

            // Chọn điểm chưa bị trùng tên/món với các điểm đã có trong lịch trình
            const place = places.find((p) => {
              const pNorm = normalized(p.name);
              return !usedPlaceNames.has(pNorm) && !Array.from(usedPlaceNames).some((un) => un.includes(pNorm) || pNorm.includes(un));
            }) || places[0];

            if (place) {
              const itemTotalCost = (place.avgPriceVnd || 0) * (trip.people || 1);
              await prisma.itineraryItem.create({
                data: {
                  itineraryDayId: newDay.id,
                  placeId: place.id,
                  order: order++,
                  startTime: slot.startTime,
                  estimatedCostVnd: itemTotalCost,
                  title: place.name,
                  category: place.category,
                  description: place.address || null,
                },
              });
              usedPlaceIds.add(place.id);
              usedPlaceNames.add(normalized(place.name));
              dayCost += itemTotalCost;
            }
          }

          await prisma.itineraryDay.update({ where: { id: newDay.id }, data: { estimatedCostVnd: dayCost } });
        }

        // Đồng bộ lưu trú (HOTEL): Ngày 1..(newDays-1) có HOTEL lúc 22:00, ngày cuối cùng không có HOTEL
        const existingHotel = allItems.find((it) => (it.category || it.place?.category) === "HOTEL");
        const allTripDaysAfterAdd = await prisma.itineraryDay.findMany({
          where: { itineraryId: tripId },
          orderBy: { dayIndex: "asc" },
          include: { items: { orderBy: { order: "asc" } } },
        });
        for (let dIdx = 0; dIdx < allTripDaysAfterAdd.length; dIdx++) {
          const d = allTripDaysAfterAdd[dIdx];
          const isFinal = dIdx === allTripDaysAfterAdd.length - 1;
          const hotelInDay = d.items.filter((it) => it.category === "HOTEL" || it.includedInPackage);
          if (isFinal) {
            if (hotelInDay.length > 0) {
              await prisma.itineraryItem.deleteMany({
                where: { id: { in: hotelInDay.map((h) => h.id) } },
              });
            }
          } else if (hotelInDay.length === 0 && existingHotel?.placeId) {
            const nextOrder = d.items.length > 0 ? Math.max(...d.items.map((it) => it.order)) + 1 : 0;
            await prisma.itineraryItem.create({
              data: {
                itineraryDayId: d.id,
                placeId: existingHotel.placeId,
                order: nextOrder,
                startTime: "22:00",
                estimatedCostVnd: 0,
                category: "HOTEL",
                includedInPackage: true,
              },
            });
          }
        }

        await prisma.itinerary.update({ where: { id: tripId }, data: { days: newDays } });
        await recomputeDayCosts(tripId);
        const added = newDays - currentDays;
        return {
          ok: true,
          message: `Đã thêm ${added} ngày vào lịch trình (${currentDays} → ${newDays} ngày). Các ngày mới đã được tự động điền hoạt động tham khảo — bạn có thể chỉnh sửa thêm.`,
          applied: { ...action, newDays },
        };
      } else if (newDays < currentDays) {
        // BỚT NGÀY: Xóa ngày cụ thể (targetDay) hoặc các ngày cuối cùng
        const sortedDays = [...trip.itineraryDays].sort((a, b) => a.dayIndex - b.dayIndex);
        let daysToDelete: typeof sortedDays = [];

        if (action.targetDay && sortedDays.some((d) => d.dayIndex === action.targetDay)) {
          // Xóa chính xác ngày chỉ định (VD: xóa Ngày 3)
          const target = sortedDays.find((d) => d.dayIndex === action.targetDay)!;
          daysToDelete = [target];
        } else {
          // Xóa từ các ngày cuối cùng
          daysToDelete = sortedDays.slice(newDays);
        }

        for (const dayToRemove of daysToDelete) {
          await prisma.itineraryItem.deleteMany({ where: { itineraryDayId: dayToRemove.id } });
          await prisma.itineraryDay.delete({ where: { id: dayToRemove.id } });
        }

        // Đánh số lại thứ tự dayIndex (Re-index) liên tục 1..N
        const remainingDays = await prisma.itineraryDay.findMany({
          where: { itineraryId: tripId },
          orderBy: { dayIndex: "asc" },
          include: { items: true },
        });

        for (let idx = 0; idx < remainingDays.length; idx++) {
          const expectedIndex = idx + 1;
          if (remainingDays[idx].dayIndex !== expectedIndex) {
            await prisma.itineraryDay.update({
              where: { id: remainingDays[idx].id },
              data: { dayIndex: expectedIndex },
            });
          }
        }

        // Ngày cuối cùng mới không cần lưu trú đêm 22:00
        if (remainingDays.length > 0) {
          const lastDay = remainingDays[remainingDays.length - 1];
          const hotelOnLastDay = lastDay.items.filter((it) => it.category === "HOTEL" || it.includedInPackage);
          if (hotelOnLastDay.length > 0) {
            await prisma.itineraryItem.deleteMany({
              where: { id: { in: hotelOnLastDay.map((h) => h.id) } },
            });
          }
        }

        await prisma.itinerary.update({ where: { id: tripId }, data: { days: remainingDays.length } });
        await recomputeDayCosts(tripId);
        const deletedDayNames = daysToDelete.map((d) => `Ngày ${d.dayIndex}`).join(", ");
        return {
          ok: true,
          message: `Đã xóa ${deletedDayNames} khỏi lịch trình. Lịch trình hiện tại còn ${remainingDays.length} ngày.`,
          applied: { ...action, newDays: remainingDays.length },
        };
      } else {
        return { ok: true, message: `Lịch trình hiện tại đã có ${newDays} ngày rồi.`, applied: null };
      }
    }

    case "ADJUST_TIME": {
      const newTimeRange = action.newTimeRange;
      if (!newTimeRange) {
        return { ok: false, message: "Mình chưa đọc được khung giờ mới. Ví dụ: \"21h đến 22h\".", applied: null };
      }
      const cand = pickBestItem(
        allItems, action.target || "", action.dayIndex, action.targetCategory,
        undefined, undefined, action.targetCategory, action.timeSlot, action.targetItemId
      );
      if (!cand) {
        return { ok: false, message: `Mình không tìm thấy hoạt động "${action.target || originalMessage}" để đổi giờ.`, applied: null };
      }
      await prisma.itineraryItem.update({ where: { id: cand.id }, data: { startTime: newTimeRange } });

      // ── Re-sort thứ tự (order) theo startTime trong cùng ngày ───────────────
      // Đảm bảo timeline và bản đồ phản ánh đúng thứ tự thời gian sau khi đổi giờ
      const dayItems = await prisma.itineraryItem.findMany({
        where: { itineraryDayId: cand.dayId },
        orderBy: { order: "asc" },
      });
      // Parse giờ bắt đầu: "HH:mm - HH:mm" → lấy phần đầu
      const parseHour = (t: string | null): number => {
        if (!t) return 99;
        const hm = t.split("-")[0].trim();
        const [h, m] = hm.split(":").map(Number);
        return isNaN(h) ? 99 : h * 60 + (m || 0);
      };
      // Giữ khách sạn (hotel_stay / HOTEL) luôn ở cuối
      const hotelItems = dayItems.filter(
        (it) => it.category === "HOTEL" || (it.startTime && parseHour(it.startTime) >= 22 * 60)
      );
      const activityItems = dayItems.filter(
        (it) => !hotelItems.includes(it)
      );
      activityItems.sort((a, b) => parseHour(a.startTime) - parseHour(b.startTime));
      const reordered = [...activityItems, ...hotelItems];
      const needsUpdate = reordered.some((it, idx) => it.order !== idx);
      if (needsUpdate) {
        await prisma.$transaction(
          reordered.map((it, idx) =>
            prisma.itineraryItem.update({ where: { id: it.id }, data: { order: idx } })
          )
        );
      }

      return { ok: true, message: `Đã đổi giờ "${itemName(cand)}" thành ${newTimeRange} (Ngày ${cand.dayIndex})${needsUpdate ? " và sắp xếp lại thứ tự trên timeline" : ""}.`, applied: { ...action, newTimeRange } };
    }

    case "ADJUST_BUDGET": {
      const vnd = action.newBudgetVnd;
      if (!vnd || vnd <= 0) {
        return {
          ok: false,
          message: "Mình chưa đọc được mức ngân sách bạn muốn. VD: \"hạn mức 2 triệu/ngày\".",
          applied: null,
        };
      }
      await prisma.itinerary.update({ where: { id: tripId }, data: { budgetCapVnd: vnd } });
      const total = trip.itineraryDays.reduce((s, d) => s + (d.estimatedCostVnd || 0), 0);
      const verdict =
        total > vnd
          ? `Tổng hiện tại ${total.toLocaleString()}đ VƯỢT hạn mức ${vnd.toLocaleString()}đ — bạn nên bớt hoạt động có chi phí cao nhất.`
          : `Tổng hiện tại ${total.toLocaleString()}đ vẫn trong hạn mức ${vnd.toLocaleString()}đ.`;
      return {
        ok: true,
        message: `Đã đặt hạn ngân sách ${vnd.toLocaleString()}đ. ${verdict}`,
        applied: { ...action, newBudgetVnd: vnd },
      };
    }

    case "REOPTIMIZE_ROUTE": {
      const targets = action.dayIndex
        ? trip.itineraryDays.filter((d) => d.dayIndex === action.dayIndex)
        : trip.itineraryDays;
      if (targets.length === 0) {
        return { ok: false, message: `Không có ngày ${action.dayIndex} trong lịch trình.`, applied: null };
      }
      let changed = 0;
      for (const day of targets) {
        // Tách riêng khách sạn và hoạt động ban ngày — Khách sạn luôn giữ cố định ở cuối ngày
        const isHotelItem = (it: TripItemRow) =>
          it.category === "HOTEL" ||
          it.place?.category === "HOTEL" ||
          it.includedInPackage ||
          it.startTime === "22:00" ||
          (Boolean(it.title) && it.title!.toLowerCase().includes("nghỉ đêm tại"));

        const hotelItems = day.items.filter(isHotelItem);
        const activeItems = day.items.filter((it) => !isHotelItem(it));

        if (activeItems.length <= 1) continue;

        const originalTimes = activeItems.map((it) => it.startTime);

        // Greedy nearest-neighbor từ điểm đầu tiên trong ngày
        const remaining = [...activeItems];
        const orderedAct: TripItemRow[] = [];
        let cur = remaining.shift()!;
        orderedAct.push(cur);
        while (remaining.length) {
          const curLat = cur.place?.latitude ?? null;
          const curLng = cur.place?.longitude ?? null;
          let bestIdx = 0;
          let bestDist = Infinity;
          remaining.forEach((cand, i) => {
            const d =
              curLat == null || cand.place?.latitude == null
                ? 0
                : haversineKm(curLat, curLng, cand.place.latitude, cand.place.longitude);
            if (d < bestDist) {
              bestDist = d;
              bestIdx = i;
            }
          });
          cur = remaining.splice(bestIdx, 1)[0];
          orderedAct.push(cur);
        }

        // Khách sạn luôn ở cuối ngày
        const ordered = [...orderedAct, ...hotelItems];
        const beforeOrder = day.items.map((i) => i.id).join(",");
        const afterOrder = ordered.map((i) => i.id).join(",");
        if (beforeOrder !== afterOrder) {
          await prisma.$transaction(
            ordered.map((it, idx) => {
              const newTime = idx < originalTimes.length ? originalTimes[idx] : it.startTime;
              return prisma.itineraryItem.update({
                where: { id: it.id },
                data: {
                  order: idx,
                  ...(newTime ? { startTime: newTime } : {}),
                },
              });
            })
          );
          changed++;
        }
      }
      return {
        ok: true,
        message: changed
          ? `Đã sắp xếp lại thứ tự theo quãng đường ngắn nhất cho ${changed} ngày.`
          : "Thứ tự hiện tại đã là tối ưu theo khoảng cách rồi.",
        applied: action,
      };
    }

    case "REMOVE": {
      const target = action.target || stripActionWords(originalMessage);
      const cand = pickBestItem(
        allItems,
        target,
        action.dayIndex,
        action.targetCategory,
        undefined,
        undefined,
        action.targetCategory,
        action.timeSlot,
        action.targetItemId
      );
      if (!cand) {
        return {
          ok: false,
          message: `Mình không tìm thấy hoạt động "${target || originalMessage}" trong lịch trình để xóa.`,
          applied: null,
        };
      }
      const name = itemName(cand);
      await prisma.itineraryItem.delete({ where: { id: cand.id } });
      await reindexDay(cand.dayId, allItems.filter((i) => i.dayId === cand.dayId && i.id !== cand.id));
      await recomputeDayCosts(tripId);
      return { ok: true, message: `Đã bỏ "${name}" khỏi Ngày ${cand.dayIndex}.`, applied: action };
    }

    case "REPLACE": {
      const maxDay = Math.max(...trip.itineraryDays.map((d) => d.dayIndex), 1);
      const msgNormDayOverride = normalized(originalMessage);
      const mExplicitDayNum = msgNormDayOverride.match(/\bngay\s*(\d+)\b/);
      let explicitDayFromMsg: number | undefined;
      if (mExplicitDayNum) {
        explicitDayFromMsg = parseInt(mExplicitDayNum[1], 10);
      } else if (/\b(ngay cuoi|hom cuoi|ngay ve|dem cuoi)\b/.test(msgNormDayOverride)) {
        explicitDayFromMsg = maxDay;
      } else if (/\b(ngay dau|hom dau|ngay dau tien)\b/.test(msgNormDayOverride)) {
        explicitDayFromMsg = 1;
      }
      const effectiveDay =
        explicitDayFromMsg ??
        action.dayIndex ??
        (/cuoi|sau cung/.test(normalized(action.target || "")) ? maxDay : (/dau|dau tien/.test(normalized(action.target || "")) ? 1 : undefined));
      if (explicitDayFromMsg) {
        action.dayIndex = explicitDayFromMsg;
        action.targetItemId = undefined;
      }

      // Giải mã đại từ anaphoric ("nó", "quán đó", "cái đó", "hoạt động đó", "cái này") hoặc truy vấn đắt nhất
      const targetNorm = normalized(action.target || "");
      const msgNorm = normalized(originalMessage);
      const isPronounTarget = /^(no|cai do|quan do|diem do|cho do|hoat dong do|cai nay)$/.test(targetNorm);
      const isCostTarget =
        /dat nhat|mac nhat|cao nhat/.test(targetNorm) ||
        /cai dat nhat|quan dat nhat|diem dat nhat|hoat dong dat nhat/.test(msgNorm) ||
        /dat nhat|mac nhat|cao nhat/.test(normalized(action.reason || ""));

      // Nếu người dùng yêu cầu thay hoạt động đắt nhất / chi phí cao nhất
      if (isCostTarget) {
        const nonHotel = allItems.filter((i) => (i.category || i.place?.category) !== "HOTEL");
        if (nonHotel.length) {
          const sorted = [...nonHotel].sort((a, b) => getItemCost(b) - getItemCost(a));
          if (sorted[0]) {
            action.target = itemName(sorted[0]);
            action.targetItemId = sorted[0].id;
            action.dayIndex = sorted[0].dayIndex;
          }
        }
      } else if (isPronounTarget || !action.target) {
        // 1. Kiểm tra xem tin nhắn trước đó của trợ lý có đề cập đến địa điểm nào trong lịch trình không
        const lastAssistant = [...history].reverse().find((h) => h.role === "assistant")?.content || "";
        const mentioned = allItems.find((it) => {
          const itName = itemName(it);
          return itName && itName.length >= 3 && lastAssistant.toLowerCase().includes(itName.toLowerCase());
        });

        if (mentioned) {
          action.target = itemName(mentioned);
          action.targetItemId = mentioned.id;
          action.dayIndex = mentioned.dayIndex;
        } else {
          // 2. Ưu tiên chọn hoạt động có chi phí cao nhất nếu câu nói / lý do liên quan đến đắt nhất hoặc đổi rẻ hơn
          const isAboutCost = /dat nhat|mac nhat|cao nhat|re hon|it ton|tiet kiem/.test(msgNorm + " " + normalized(action.reason || ""));
          const nonHotel = allItems.filter((i) => (i.category || i.place?.category) !== "HOTEL");
          if (isAboutCost && nonHotel.length) {
            const sorted = [...nonHotel].sort((a, b) => getItemCost(b) - getItemCost(a));
            if (sorted[0]) {
              action.target = itemName(sorted[0]);
              action.targetItemId = sorted[0].id;
              action.dayIndex = sorted[0].dayIndex;
            }
          }
        }
      }

      // Xử lý khi người dùng phản hồi tiếp nối gợi ý của trợ lý ("thay bằng nó đi", "lấy quán đó đi", "đổi thành cái đó đi")
      const isFollowUpSuggested = /thay bang no|thay bang cai do|doi thanh cai do|lay quan do|chon cai do|chuyen sang cai do/.test(msgNorm);
      if (isFollowUpSuggested) {
        const lastAssistant = [...history].reverse().find((h) => h.role === "assistant")?.content || "";
        const mSuggested =
          lastAssistant.match(/(?:thay bằng|gợi ý.*thay bằng|thay thế bằng)\s*["“](.+?)["”]/i) ||
          lastAssistant.match(/thay bằng\s+([A-ZÀ-Ỹ][\w\s]+?)(?:\s+với giá|\s+khoảng|[.,!]|$)/i);
        if (mSuggested) {
          action.replacement = mSuggested[1].trim();
        }
      }

      // Tự động nhận diện thay đại / bất kỳ và tự sửa lỗi inversion
      const isWildcard =
        action.targetSelectionMode === "any_compatible" ||
        /dai|bat ky|bat cu|cai nao|cho nao|nao do|cung duoc|tuy y/.test(normalized(action.target || "")) ||
        /thay dai|thay bat ky|doi bat ky|bat ky cai nao/.test(msgNorm);

      if (isWildcard) {
        action.targetSelectionMode = "any_compatible";
        if (!action.replacement || action.replacement === action.target || /dai|bat ky|cai nao/.test(normalized(action.replacement))) {
          const mRepl = originalMessage.match(/(?:thành|sang|bằng|by)\s+(.+?)(?:\s+đi|\s+nào|\s+nhé|[.!?]|$)/i);
          if (mRepl) {
            action.replacement = mRepl[1].trim();
          } else if (action.target && !/dai|bat ky|cai nao/.test(normalized(action.target))) {
            action.replacement = action.target;
          }
        }
        action.target = "bất kỳ";
      } else {
        const exists = pickBestItem(allItems, action.target || "", effectiveDay);
        if (!exists) {
          const isGenericFood = /chay|cafe|tra sua|lau|nuong|pho|bun|com/.test(normalized(action.target || ""));
          if (isGenericFood && !isPronounTarget) {
            action.replacement = action.target;
            action.target = "bất kỳ";
            action.targetSelectionMode = "any_compatible";
          }
        }
      }

      const target = action.target || "";
      const effectiveHint = action.targetCategory || action.replacementCategory;
      const cand = pickBestItem(
        allItems,
        target,
        effectiveDay,
        effectiveHint,
        action.targetSelectionMode,
        action.replacement,
        action.targetCategory,
        action.timeSlot,
        action.targetItemId
      );
      if (!cand) {
        // Fallback thông minh: nếu yêu cầu thay thế một khung giờ chưa có hoạt động (VD: tối Ngày 2 chưa có hoạt động tham quan),
        // tự động chuyển thành ADD để thêm hoạt động mới vào ngày đó thay vì báo lỗi hoặc đè lên khách sạn.
        if (action.replacement && effectiveDay) {
          action.action = "ADD";
          action.target = action.replacement;
          action.dayIndex = effectiveDay;
          return applyItineraryEdit(tripId, action, originalMessage);
        }
        return {
          ok: false,
          message: `Mình không tìm thấy hoạt động "${target}" trong lịch trình để thay.`,
          applied: null,
        };
      }

      // Kiểm tra xem địa điểm thay thế người dùng yêu cầu có trùng với các địa điểm đang có trong lịch trình không (loại trừ nơi lưu trú)
      if (action.replacement && !action.allowDuplicate) {
        const replNorm = normalized(action.replacement);
        const existingDup = allItems.find((it) => {
          if (it.id === cand.id) return false;
          if (it.category === "HOTEL" || it.place?.category === "HOTEL" || it.includedInPackage) {
            return false;
          }
          const nameNorm = normalized(itemName(it));
          return nameNorm === replNorm || (replNorm.length >= 5 && (nameNorm.includes(replNorm) || replNorm.includes(nameNorm)));
        });
        if (existingDup) {
          return {
            ok: false,
            message: `⚠️ Cảnh báo trùng lặp: Địa điểm "${itemName(existingDup)}" đã có trong lịch trình tại Ngày ${existingDup.dayIndex}. Vui lòng chọn địa điểm khác để tránh lặp lại.`,
            applied: null,
          };
        }
      }

      // Closed-world: chỉ chọn Place CÙNG thành phố, chưa có trong lịch trình.
      const usedIds = new Set(allItems.map((i) => i.placeId).filter(Boolean));
      const replNorm = normalized(action.replacement || target);
      const rawTokens = replNorm.split(/\s+/).filter((t) => t.length >= 2);
      const specificTokens = rawTokens.filter((t) => !GENERIC_REPLACE_WORDS.has(t));
      const isGenericRequest = specificTokens.length === 0;

      // Ưu tiên category hint từ chính action.replacement hoặc Schema LLM trước
      const ownCategory = cand.category || cand.place?.category || null;
      const isCandRestaurant = ownCategory === "RESTAURANT";
      const candPlaceName = itemName(cand);
      const isCandCafe = /cafe|ca phe|tra sua|quan nuoc/.test(normalized(candPlaceName));
      const isHotel =
        (action.targetCategory === "HOTEL" && (!action.replacementCategory || action.replacementCategory === "HOTEL")) ||
        action.replacementCategory === "HOTEL" ||
        /khach san|hotel|homestay|resort|nha nghi/.test(replNorm) ||
        /khach san|hotel|homestay|resort|nha nghi/.test(normalized(target));
      if (isHotel && !action.scope) {
        return {
          ok: false,
          message: "Bạn muốn đổi chỗ ở cho toàn bộ chuyến đi hay chỉ một đêm cụ thể? Nếu chỉ một đêm, bạn cho mình biết Ngày mấy nhé.",
          applied: null,
        };
      }
      if (isHotel && action.scope === "SINGLE_DAY" && !action.dayIndex) {
        return {
          ok: false,
          message: "Bạn muốn đổi chỗ ở cho đêm nào? Bạn cho mình biết Ngày mấy nhé.",
          applied: null,
        };
      }
      const hint = isHotel
        ? "HOTEL"
        : (action.replacementCategory || (isGenericRequest ? ownCategory : undefined));
      const explicitHint = !isGenericRequest && hint ? hint : undefined;
      const targetCategory = action.replacementCategory || (isHotel ? "HOTEL" : (explicitHint ? (explicitHint as any) : (isCandRestaurant ? "RESTAURANT" : (action.targetCategory || (hint as any)))));
      const targetTags = action.replacementTags || [];
      const hintArray = Array.isArray(hint) ? hint : (hint ? [hint] : undefined);
      const origNorm = normalized(originalMessage);
      const isChay = !isHotel && (replNorm.includes("chay") || targetTags.some((t: string) => t.includes("chay")));

      // Tiêu chí tìm kiếm do Agent quyết định hoặc trích xuất từ câu nói
      const effectiveCriteria: PlaceSearchCriteria = {
        ...(action.searchCriteria || parseSearchCriteria(undefined, originalMessage)),
      };
      if (isHotel) effectiveCriteria.category = "HOTEL";
      else if (targetCategory && !effectiveCriteria.category) effectiveCriteria.category = targetCategory as any;

      if (targetTags.length > 0 && !effectiveCriteria.tags?.length) {
        effectiveCriteria.tags = targetTags;
      }
      if (action.excludeKeywords?.length && !effectiveCriteria.excludeKeywords?.length) {
        effectiveCriteria.excludeKeywords = action.excludeKeywords;
      }

      // "rẻ hơn" hoặc yêu cầu giá trần
      const wantsCheaper = /re hon|it ton|tiet kiem|gia thap|hoi dat|dat qua|mac qua/.test(origNorm) || action.replacementTags?.includes("cheaper");
      const directCostApply = (typeof cand.estimatedCostVnd === "number" && cand.estimatedCostVnd > 0) ? cand.estimatedCostVnd : 0;
      const placeCostApply = (cand.place?.avgPriceVnd && cand.place.avgPriceVnd > 0) ? cand.place.avgPriceVnd : 0;
      const originalCost = directCostApply > 0 ? directCostApply : placeCostApply;
      if (wantsCheaper && originalCost > 0) {
        effectiveCriteria.maxPriceVnd = effectiveCriteria.maxPriceVnd
          ? Math.min(effectiveCriteria.maxPriceVnd, originalCost - 1)
          : originalCost - 1;
      } else if (wantsCheaper && originalCost <= 0 && !effectiveCriteria.maxPriceVnd) {
        if (isHotel) {
          effectiveCriteria.sortBy = "PRICE_ASC";
        } else {
          return { ok: false, message: `Mình chưa có chi phí của "${candPlaceName}" nên không thể cam kết một lựa chọn rẻ hơn.`, applied: null };
        }
      }

      // Tọa độ tham chiếu nếu cand có tọa độ và người dùng chưa chỉ định landmark khác
      const refCoords = (cand.place?.latitude && cand.place?.longitude)
        ? { latitude: cand.place.latitude, longitude: cand.place.longitude }
        : null;

      let candidates = await retrievePlaces(trip.city, effectiveCriteria, {
        excludeIds: [...usedIds] as string[],
        referenceCoordinates: refCoords,
        take: 50,
      });

      if (candidates.length === 0) {
        const priceMsg = effectiveCriteria.maxPriceVnd ? ` dưới ${effectiveCriteria.maxPriceVnd.toLocaleString()}đ` : "";
        const nearMsg = effectiveCriteria.nearPlaceName ? ` gần ${effectiveCriteria.nearPlaceName}` : "";
        return {
          ok: false,
          message: `Không tìm thấy địa điểm${priceMsg}${nearMsg} phù hợp với yêu cầu trong dữ liệu ${trip.city}. Bạn có thể thử nới lỏng mức giá hoặc khoảng cách hơn nhé.`,
          applied: null,
        };
      }

      // 1. Loại bỏ các địa điểm trùng món ăn / thương hiệu với điểm đang bị thay thế (tránh đổi từ lẩu gà lá é sang lẩu gà lá é khác)
      let eligibleCandidates = candidates.filter((p) => !isSameDishOrBrand(candPlaceName, p.name));
      if (eligibleCandidates.length === 0) {
        eligibleCandidates = candidates;
      }

      // Nếu quán cũ là Cà phê hoặc người dùng yêu cầu rõ "quán cà phê khác", "đổi cafe":
      // thì ưu tiên tuyệt đối tìm quán cà phê / trà / ngắm cảnh, KHÔNG BAO GIỜ đổi sang quán ăn, lẩu nướng hay rooftop bar
      const wantsCafe = !(/quan an|bua trua|bua toi|an trua|an toi/.test(origNorm)) && (isCandCafe || /cafe|ca phe|tra sua|quan nuoc/.test(replNorm) || /cafe|ca phe/.test(origNorm));
      const wantsMainMeal = /quan an|bua trua|bua toi|an trua|an toi|nha hang/.test(origNorm) && !/cafe|ca phe|coffee|tra sua/.test(origNorm);
      if (wantsCafe) {
        const cafeCandidates = eligibleCandidates.filter((p) => {
          const pn = normalized(p.name);
          const hasCafeTag = p.tags?.some((t: string) => /cafe|ca phe|tra|coffee/i.test(normalized(t)));
          return (pn.includes("cafe") || pn.includes("ca phe") || pn.includes("coffee") || hasCafeTag) && !pn.includes("bar") && !pn.includes("pub") && !pn.includes("nhau");
        });
        if (cafeCandidates.length > 0) {
          eligibleCandidates = cafeCandidates;
        }
      } else if (wantsMainMeal) {
        const mealCandidates = eligibleCandidates.filter((p) => {
          const pn = normalized(p.name);
          return !/^(cafe|ca phe|coffee|tra sua|tiem banh)/.test(pn) && !pn.includes("coffee") && !pn.includes("ca phe");
        });
        if (mealCandidates.length > 0) {
          eligibleCandidates = mealCandidates;
        }
      }

      // 2. Loại bỏ các địa điểm người dùng chê/ngán/không muốn ăn trong câu nói
      // VD: "gà lá é ngán lắm", "không phải gà lá é", "đừng ăn lẩu nữa"
      const mNegative = origNorm.match(/(?:khong phai|cho khong phai|chu khong phai|ngan|chan|dung an|khong an|khong muon an)\s+([a-z0-9\s]+?)(?:ay|nua|lam|nhe|di|co|[.,!?]|$)/i);
      if (mNegative) {
        const negKeyword = mNegative[1].trim();
        const negTokens = negKeyword.split(/\s+/).filter((t) => t.length >= 2 && !GENERIC_REPLACE_WORDS.has(t));
        if (negTokens.length > 0) {
          const filtered = eligibleCandidates.filter((p) => {
            const pNorm = normalized(p.name);
            return !negTokens.every((nt) => pNorm.includes(nt));
          });
          if (filtered.length > 0) eligibleCandidates = filtered;
        }
      }

      // 3. Loại bỏ các từ khóa do Tool-Calling Agent chỉ định (excludeKeywords)
      if (effectiveCriteria.excludeKeywords && effectiveCriteria.excludeKeywords.length > 0) {
        const excludes = effectiveCriteria.excludeKeywords.map((k) => normalized(k)).filter(Boolean);
        if (excludes.length > 0) {
          const filtered = eligibleCandidates.filter((p) => {
            const pNorm = normalized(p.name);
            return !excludes.some((ex) => pNorm.includes(ex));
          });
          if (filtered.length > 0) eligibleCandidates = filtered;
        }
      }

      if (effectiveCriteria.maxPriceVnd) {
        const cheaper = eligibleCandidates.filter((p) => (p.avgPriceVnd ?? 0) <= effectiveCriteria.maxPriceVnd!);
        if (cheaper.length > 0) eligibleCandidates = cheaper;
      }

      let best: (typeof candidates)[number] | null = action.replacementPlaceId
        ? eligibleCandidates.find((place) => place.id === action.replacementPlaceId) ?? null
        : null;
      if (!best && isGenericRequest) {
        best = [...eligibleCandidates].sort(
          (a, b) => wantsCheaper
            ? (a.avgPriceVnd ?? Infinity) - (b.avgPriceVnd ?? Infinity) || (b.rating ?? 0) - (a.rating ?? 0)
            : (b.rating ?? 0) - (a.rating ?? 0) || (b.avgPriceVnd ?? 0) - (a.avgPriceVnd ?? 0)
        )[0] ?? null;
      } else if (!best) {
        let bestScore = -1;
        for (const p of eligibleCandidates) {
          const ns = normalized(p.name);
          let score = 0;
          if (isChay && (ns.includes("chay") || p.description?.toLowerCase().includes("chay"))) {
            score += 5.0;
          }
          if (targetCategory && p.category === targetCategory) score += 2.0;
          if (targetTags.length > 0) {
            for (const tag of targetTags) {
              const tagNorm = normalized(tag);
              if (p.tags?.some((t: string) => normalized(t).includes(tagNorm)) || ns.includes(tagNorm)) {
                score += 3.0;
              }
            }
          }
          if (replNorm.includes("cho dem") && ns.includes("cho dem")) score += 4.0;
          if (ns.includes(replNorm) || replNorm.includes(ns)) score += 3.0;
          for (const t of specificTokens) {
            if (ns.includes(t)) score += 1.5;
          }
          if (hintArray && hintArray.includes(p.category)) score += 0.5;
          if (p.rating) score += Math.min(p.rating / 10, 0.3);
          if (wantsCheaper && originalCost > 0) score += Math.max(0, (originalCost - (p.avgPriceVnd ?? originalCost)) / originalCost) * 2;
          if (score > bestScore) {
            bestScore = score;
            best = p;
          }
        }
      }
      if (!best) {
        return {
          ok: false,
          message: `Không có địa điểm thay thế phù hợp trong dữ liệu ${trip.city}.`,
          applied: null,
        };
      }
      const oldName = itemName(cand);
      if (isHotel && action.scope === "ALL_TRIP") {
        // Cập nhật nơi lưu trú cho toàn bộ các ngày có khách sạn trong chuyến đi
        const hotelItems = allItems.filter(
          (i) => (i.category || i.place?.category) === "HOTEL" || i.placeId === cand.placeId
        );
        for (const hItem of hotelItems) {
          await prisma.itineraryItem.update({
            where: { id: hItem.id },
            data: {
              placeId: best.id,
              title: null,
              description: best.address,
              category: "HOTEL",
              estimatedCostVnd: hItem.includedInPackage ? 0 : (best.avgPriceVnd ?? hItem.estimatedCostVnd),
            },
          });
        }
        await recomputeDayCosts(tripId);
        return {
          ok: true,
          message: `Đã đổi nơi lưu trú từ "${oldName}" sang "${best.name}" cho toàn bộ chuyến đi.`,
          applied: action,
        };
      }

      const newItemCost = isHotel
        ? (cand.includedInPackage ? 0 : (best.avgPriceVnd ?? cand.estimatedCostVnd))
        : (typeof best.avgPriceVnd === "number" ? best.avgPriceVnd * (trip.people || 1) : cand.estimatedCostVnd);

      await prisma.itineraryItem.update({
        where: { id: cand.id },
        data: {
          placeId: best.id,
          title: null, // để Place.name làm tên hiển thị
          description: best.address,
          category: isHotel ? "HOTEL" : null,
          estimatedCostVnd: newItemCost,
        },
      });
      await recomputeDayCosts(tripId);
      return {
        ok: true,
        message: isHotel
          ? `Đã đổi khách sạn "${oldName}" thành "${best.name}" (Ngày ${cand.dayIndex}).`
          : `Đã thay "${oldName}" bằng "${best.name}" (Ngày ${cand.dayIndex}).`,
        applied: action,
      };
    }

    case "ADD": {
      const target = action.target || stripActionWords(originalMessage);
      const dayIndex = action.dayIndex ?? trip.itineraryDays[0]?.dayIndex ?? 1;
      const day = trip.itineraryDays.find((d) => d.dayIndex === dayIndex);
      if (!day) {
        return { ok: false, message: `Lịch trình không có Ngày ${dayIndex}.`, applied: null };
      }

      // Kiểm tra xem địa điểm muốn thêm có trùng với các địa điểm đang có trong lịch trình không (loại trừ nơi lưu trú)
      if (target && !action.allowDuplicate) {
        const targetNorm = normalized(target);
        const existingDup = allItems.find((it) => {
          if (it.category === "HOTEL" || it.place?.category === "HOTEL" || it.includedInPackage) {
            return false;
          }
          const nameNorm = normalized(itemName(it));
          return nameNorm === targetNorm || (targetNorm.length >= 5 && (nameNorm.includes(targetNorm) || targetNorm.includes(nameNorm)));
        });
        if (existingDup) {
          return {
            ok: false,
            message: `⚠️ Cảnh báo trùng lặp: Địa điểm "${itemName(existingDup)}" đã có trong lịch trình tại Ngày ${existingDup.dayIndex}. Bạn hãy chọn điểm đến khác nhé.`,
            applied: null,
          };
        }
      }

      const usedIds = action.allowDuplicate
        ? new Set<string>()
        : new Set(allItems.map((i) => i.placeId).filter(Boolean));
      const targetNorm = normalized(target);
      const tokens = targetNorm.split(/\s+/).filter((t) => t.length >= 3);
      const targetCategory = action.replacementCategory;
      const targetTags = action.replacementTags || [];

      const effectiveCriteria: PlaceSearchCriteria = {
        ...(action.searchCriteria || parseSearchCriteria(undefined, originalMessage)),
      };
      if (targetCategory && !effectiveCriteria.category) {
        effectiveCriteria.category = targetCategory as any;
      }
      if (targetTags.length > 0 && !effectiveCriteria.tags?.length) {
        effectiveCriteria.tags = targetTags;
      }
      if (action.excludeKeywords?.length && !effectiveCriteria.excludeKeywords?.length) {
        effectiveCriteria.excludeKeywords = action.excludeKeywords;
      }
      if (!effectiveCriteria.query && !isGenericCategoryOrTerm(target)) {
        effectiveCriteria.query = target;
      }

      let candidates = await retrievePlaces(trip.city, effectiveCriteria, {
        excludeIds: action.allowDuplicate ? [] : ([...usedIds] as string[]),
        take: 50,
      });

      // applyAdd return:
      if (candidates.length === 0) {
        const priceMsg = effectiveCriteria.maxPriceVnd ? ` dưới ${effectiveCriteria.maxPriceVnd.toLocaleString()}đ` : "";
        const nearMsg = effectiveCriteria.nearPlaceName ? ` gần ${effectiveCriteria.nearPlaceName}` : "";
        return {
          ok: false,
          message: `Không tìm thấy địa điểm${priceMsg}${nearMsg} phù hợp với "${target}" trong dữ liệu ${trip.city}.`,
          applied: null,
        };
      }

      // Nếu người dùng nêu tên/đặc trưng cụ thể, retrieval chỉ trả về các
      // điểm có bằng chứng lexical. LLM vẫn chọn trong nhóm này, không thể
      // đổi "Chợ Đêm" thành một homestay chỉ vì rating tốt hơn.
      const lexicalMatches = candidates.filter((place) => {
        const haystack = `${normalized(place.name)} ${place.tags?.map(normalized).join(" ") || ""}`;
        return tokens.some((token) => haystack.includes(token));
      });
      if (lexicalMatches.length > 0) candidates = lexicalMatches;

      if (action.excludeKeywords && action.excludeKeywords.length > 0) {
        const excludes = action.excludeKeywords.map((k) => normalized(k)).filter(Boolean);
        if (excludes.length > 0) {
          const filtered = candidates.filter((p) => {
            const pNorm = normalized(p.name);
            return !excludes.some((ex) => pNorm.includes(ex));
          });
          if (filtered.length > 0) candidates = filtered;
        }
      }
      let best: (typeof candidates)[number] | null = action.replacementPlaceId
        ? candidates.find((place) => place.id === action.replacementPlaceId) ?? null
        : null;
      let bestScore = 0;
      for (const p of best ? [] : candidates) {
        const ns = normalized(p.name);
        let score = 0;
        for (const t of tokens) if (ns.includes(t)) score += 0.4;
        if (targetCategory && p.category === targetCategory) score += 2.0;
        if (targetTags.length > 0) {
          for (const tag of targetTags) {
            const tagNorm = normalized(tag);
            if (p.tags?.some((t: string) => normalized(t).includes(tagNorm)) || ns.includes(tagNorm)) {
              score += 3.0;
            }
          }
        }
        if (targetNorm.includes("cho dem") && ns.includes("cho dem")) score += 3.0;
        if (ns.includes(targetNorm) || targetNorm.includes(ns)) score += 2.0;
        // Chưa từng vào itinerary nào + có rating → ưu tiên
        if (!p.items.length) score += 0.1;
        if (p.rating) score += Math.min(p.rating / 10, 0.2);
        if (score > bestScore) {
          bestScore = score;
          best = p;
        }
      }
      // Không được "fallback" sang một nơi bất kỳ theo rating: đó là nguồn
      // của các gợi ý vô căn cứ như Homestay khi khách yêu cầu Chợ Đêm.
      if (!best || (!action.replacementPlaceId && bestScore <= 0)) {
        return {
          ok: false,
          message: `Mình chưa tìm được địa điểm khớp rõ với "${target}" trong dữ liệu ${trip.city}. Bạn có thể nêu lại tên hoặc chọn một gợi ý cụ thể không?`,
          applied: null,
        };
      }

      // Sắp xếp thứ tự thông minh: Nếu ngày có Khách Sạn (HOTEL hoặc slot 22:00) ở cuối, chèn vào trước khách sạn
      const hotelItem = day.items.find(
        (it) => it.category === "HOTEL" || it.place?.category === "HOTEL" || (it.startTime && it.startTime.startsWith("22:"))
      );
      if (hotelItem) {
        await prisma.itineraryItem.create({
          data: {
            itineraryDayId: day.id,
            placeId: best.id,
            order: hotelItem.order,
            startTime: "20:00 - 21:30",
            estimatedCostVnd: best.avgPriceVnd,
          },
        });
        await prisma.itineraryItem.update({
          where: { id: hotelItem.id },
          data: { order: hotelItem.order + 1 },
        });
      } else {
        const maxOrder = day.items.reduce((m, it) => Math.max(m, it.order), -1);
        await prisma.itineraryItem.create({
          data: {
            itineraryDayId: day.id,
            placeId: best.id,
            order: maxOrder + 1,
            startTime: "20:00 - 21:30",
            estimatedCostVnd: best.avgPriceVnd,
          },
        });
      }
      await recomputeDayCosts(tripId);
      return {
        ok: true,
        message: `Đã thêm "${best.name}" vào Ngày ${dayIndex}.`,
        applied: action,
      };
    }

    case "ADJUST_TIME": {
      const newTimeRange = action.newTimeRange;
      if (!newTimeRange) {
        return { ok: false, message: "Mình chưa đọc được khung giờ mới. Ví dụ: \"21h đến 22h\".", applied: null };
      }
      const cand = pickBestItem(
        allItems,
        action.target || "",
        action.dayIndex,
        action.targetCategory,
        undefined,
        undefined,
        action.targetCategory,
        action.timeSlot,
        action.targetItemId
      );
      if (!cand) {
        return {
          ok: false,
          message: `Mình không tìm thấy hoạt động "${action.target || originalMessage}" để đổi giờ.`,
          applied: null,
        };
      }
      await prisma.itineraryItem.update({
        where: { id: cand.id },
        data: { startTime: newTimeRange },
      });

      // Tự động sắp xếp lại thứ tự (order) theo startTime trong cùng ngày
      const dayItems = await prisma.itineraryItem.findMany({
        where: { itineraryDayId: cand.dayId },
      });
      dayItems.sort((a, b) => {
        const parseMin = (str?: string | null) => {
          if (!str) return null;
          const cleaned = str.trim().toLowerCase();
          const firstPart = cleaned.split(/[-–—to]/)[0].trim();
          const m = firstPart.match(/^(\d{1,2})[:h](\d{2})?$/);
          if (!m) return null;
          return parseInt(m[1], 10) * 60 + (m[2] ? parseInt(m[2], 10) : 0);
        };
        const tA = parseMin(a.startTime);
        const tB = parseMin(b.startTime);
        if (tA == null && tB == null) return 0;
        if (tA == null) return 1;
        if (tB == null) return -1;
        return tA - tB;
      });
      for (let idx = 0; idx < dayItems.length; idx++) {
        await prisma.itineraryItem.update({
          where: { id: dayItems[idx].id },
          data: { order: idx },
        });
      }

      return {
        ok: true,
        message: `Đã đổi giờ "${itemName(cand)}" thành ${newTimeRange} (Ngày ${cand.dayIndex}) và cập nhật lại thứ tự lịch trình.`,
        applied: action,
      };
    }

    default:
      return { ok: true, message: "", applied: null };
  }
}

export interface PreviewResult {
  canApply: boolean;
  message: string;
  summary: string;
  action: EditAction;
}

/**
 * Xem trước thay đổi (Preview) trước khi áp dụng vào Database.
 * Đưa ra câu hỏi xác nhận cho du khách.
 */
export async function previewItineraryEdit(
  tripId: string,
  action: EditAction,
  originalMessage: string,
  history: Array<{ role: string; content: string }> = []
): Promise<PreviewResult> {
  const trip = await prisma.itinerary.findUnique({
    where: { id: tripId },
    include: tripInclude,
  });
  if (!trip) {
    return {
      canApply: false,
      message: "Không tìm thấy lịch trình để thực hiện thay đổi.",
      summary: "Lỗi tìm lịch trình",
      action,
    };
  }

  const allItems: Array<TripItemRow & { dayId: string; dayIndex: number }> = trip.itineraryDays.flatMap(
    (d) => d.items.map((it) => ({ ...it, dayId: d.id, dayIndex: d.dayIndex }))
  );

  switch (action.action) {
    case "COMPOSITE": {
      const parts: string[] = [];
      const summaries: string[] = [];
      const newPeople = action.newPeople;
      const newDays = action.newDays;
      const newBudget = action.newBudgetVnd;
      const currentDays = trip.itineraryDays.length;

      if (newPeople && newPeople !== trip.people) {
        parts.push(`đổi số người tham gia từ **${trip.people}** thành **${newPeople} người**`);
        summaries.push(`Số người: ${newPeople}`);
      }
      if (newDays && newDays !== currentDays) {
        if (newDays > currentDays) {
          const added = newDays - currentDays;
          parts.push(`thêm **${added} ngày** vào lịch trình (${currentDays} → ${newDays} ngày)`);
          summaries.push(`Thêm ${added} ngày`);
        } else {
          const removed = currentDays - newDays;
          parts.push(`bớt **${removed} ngày** (${currentDays} → ${newDays} ngày)`);
          summaries.push(`Bớt ${removed} ngày`);
        }
      }
      if (newBudget && newBudget > 0) {
        parts.push(`điều chỉnh hạn mức ngân sách thành **${newBudget.toLocaleString()}đ**`);
        summaries.push(`Ngân sách: ${newBudget.toLocaleString()}đ`);
      }

      if (parts.length === 0) {
        return {
          canApply: false,
          message: "Các thông số bạn yêu cầu đều trùng khớp với thông số hiện tại của lịch trình.",
          summary: "Không có thay đổi",
          action,
        };
      }

      return {
        canApply: true,
        message: `Tôi dự kiến ${parts.join(" và ")}. Các ngày mới (nếu có) sẽ được tự động điền hoạt động tham khảo. Bạn có xác nhận áp dụng không?`,
        summary: summaries.join(", "),
        action,
      };
    }

    case "ADJUST_PEOPLE": {
      const people = action.newPeople;
      if (!people) return { canApply: false, message: "Mình chưa đọc được số người mới. Ví dụ: \"đổi thành 3 người\".", summary: "Số người không hợp lệ", action };
      return {
        canApply: true,
        message: `Tôi dự kiến đổi số người tham gia từ **${trip.people}** thành **${people} người**. Bạn có xác nhận không?`,
        summary: `Đổi số người thành ${people}`,
        action: { ...action, newPeople: people },
      };
    }

    case "ADJUST_DAYS": {
      const currentDays = trip.itineraryDays.length;
      if (action.targetDay && currentDays <= 1) {
        return { canApply: false, message: "Lịch trình chỉ còn 1 ngày, không thể xóa thêm ngày nữa.", summary: "Không thể xóa", action };
      }
      const newDays = resolveAdjustedDaysCount(action.newDays, action.targetDay, currentDays);
      if (!newDays || newDays < 1) return { canApply: false, message: "Mình chưa đọc được số ngày mới. Ví dụ: \"đổi thành 3 ngày 2 đêm\" hoặc \"thêm 1 ngày nữa\".", summary: "Số ngày không hợp lệ", action };
      if (newDays > 14) return { canApply: false, message: "Hệ thống hỗ trợ tối đa 14 ngày cho mỗi chuyến đi.", summary: "Vượt giới hạn", action };
      if (newDays === currentDays && !action.targetDay) return { canApply: false, message: `Lịch trình hiện tại đã có ${currentDays} ngày rồi.`, summary: "Không thay đổi", action };

      if (newDays > currentDays) {
        const added = newDays - currentDays;
        return {
          canApply: true,
          message: `Tôi dự kiến **thêm ${added} ngày** vào lịch trình (hiện tại ${currentDays} ngày → ${newDays} ngày ${newDays - 1} đêm). Các ngày mới sẽ được tự động điền hoạt động tham khảo. Bạn có xác nhận không?`,
          summary: `Thêm ${added} ngày (${currentDays} → ${newDays} ngày)`,
          action: { ...action, newDays },
        };
      } else {
        const removed = currentDays - newDays;
        let dayNotice = "";
        if (action.targetDay && trip.itineraryDays.some((d) => d.dayIndex === action.targetDay)) {
          dayNotice = `Ngày ${action.targetDay}`;
        } else {
          dayNotice = trip.itineraryDays
            .sort((a, b) => b.dayIndex - a.dayIndex)
            .slice(0, removed)
            .map((d) => `Ngày ${d.dayIndex}`)
            .join(", ");
        }
        return {
          canApply: true,
          message: `Tôi dự kiến **xóa ${dayNotice}** khỏi lịch trình (hiện tại ${currentDays} ngày → ${newDays} ngày). Toàn bộ hoạt động trong ngày này sẽ được xóa và các ngày sau sẽ tự động dồn lên. Bạn có xác nhận không?`,
          summary: `Xóa ${dayNotice} (${currentDays} → ${newDays} ngày)`,
          action: { ...action, newDays, targetDay: action.targetDay },
        };
      }
    }

    case "ADJUST_TIME": {
      const newTimeRange = action.newTimeRange;
      if (!newTimeRange) {
        return { canApply: false, message: "Mình chưa đọc được khung giờ mới. Ví dụ: \"21h đến 22h\".", summary: "Khung giờ không hợp lệ", action };
      }
      const cand = pickBestItem(
        allItems, action.target || "", action.dayIndex, action.targetCategory,
        undefined, undefined, action.targetCategory, action.timeSlot, action.targetItemId
      );
      if (!cand) {
        return { canApply: false, message: `Mình không tìm thấy hoạt động "${action.target || originalMessage}" để đổi giờ.`, summary: "Không tìm thấy hoạt động", action };
      }
      return {
        canApply: true,
        message: `Tôi dự kiến đổi giờ **"${itemName(cand)}"** thành **${newTimeRange}** vào Ngày ${cand.dayIndex}. Bạn có xác nhận không?`,
        summary: `Đổi giờ "${itemName(cand)}" thành ${newTimeRange}`,
        action: { ...action, targetItemId: cand.id, dayIndex: cand.dayIndex, newTimeRange },
      };
    }

    case "ADJUST_BUDGET": {
      const vnd = action.newBudgetVnd;
      if (!vnd || vnd <= 0) {
        return {
          canApply: false,
          message: "Mình chưa đọc được mức ngân sách bạn muốn điều chỉnh. Bạn có thể nêu rõ như: 'hạn mức 2 triệu/người'.",
          summary: "Ngân sách không hợp lệ",
          action,
        };
      }
      return {
        canApply: true,
        message: `Tôi dự kiến điều chỉnh hạn mức ngân sách của chuyến đi thành **${vnd.toLocaleString()}đ**. Bạn có xác nhận áp dụng thay đổi này không?`,
        summary: `Đổi hạn mức ngân sách thành ${vnd.toLocaleString()}đ`,
        action: { ...action, newBudgetVnd: vnd },
      };
    }

    case "REOPTIMIZE_ROUTE": {
      const dayText = action.dayIndex ? `Ngày ${action.dayIndex}` : "toàn bộ các ngày trong chuyến đi";
      return {
        canApply: true,
        message: `Tôi dự kiến tính toán lại và sắp xếp các địa điểm của **${dayText}** theo khoảng cách địa lý ngắn nhất để tiết kiệm thời gian di chuyển. Bạn có muốn áp dụng không?`,
        summary: `Tối ưu lại cung đường di chuyển (${dayText})`,
        action,
      };
    }

    case "REMOVE": {
      // Giải mã đại từ anaphoric ("nó", "quán đó", "cái đó", "hoạt động đó", "cái này") cho REMOVE
      const removeTargetNorm = normalized(action.target || "");
      const isRemovePronoun = /^(no|cai do|quan do|diem do|cho do|hoat dong do|cai nay)$/.test(removeTargetNorm);
      if (isRemovePronoun || !action.target) {
        const lastAssistant = [...history].reverse().find((h) => h.role === "assistant")?.content || "";
        const mentioned = allItems.find((it) => {
          const itName = itemName(it);
          return itName && itName.length >= 3 && lastAssistant.toLowerCase().includes(itName.toLowerCase());
        });
        if (mentioned) {
          action.target = itemName(mentioned);
          action.targetItemId = mentioned.id;
          action.dayIndex = mentioned.dayIndex;
        }
      }

      const target = action.target || stripActionWords(originalMessage);
      const cand = pickBestItem(
        allItems,
        target,
        action.dayIndex,
        action.targetCategory,
        undefined,
        undefined,
        action.targetCategory,
        action.timeSlot,
        action.targetItemId
      );
      if (!cand) {
        return {
          canApply: false,
          message: `Mình không tìm thấy hoạt động "${target || originalMessage}" trong lịch trình để xóa. Bạn vui lòng kiểm tra lại tên hoạt động nhé.`,
          summary: "Không tìm thấy điểm để xóa",
          action,
        };
      }
      const name = itemName(cand);
      const costSave = cand.estimatedCostVnd ? ` (tiết kiệm khoảng ${cand.estimatedCostVnd.toLocaleString()}đ)` : "";
      return {
        canApply: true,
        message: `Tôi dự kiến xóa hoạt động **"${name}"** khỏi Ngày ${cand.dayIndex}${costSave}. Bạn có xác nhận xóa hoạt động này không?`,
        summary: `Xóa "${name}" khỏi Ngày ${cand.dayIndex}`,
        action: {
          ...action,
          targetItemId: cand.id,
          targetPlaceId: cand.placeId ?? undefined,
          target: name,
          dayIndex: cand.dayIndex,
          targetCategory: (cand.category || cand.place?.category) as PlaceCategory | undefined,
        },
      };
    }

    case "REPLACE": {
      const maxDay = Math.max(...trip.itineraryDays.map((d) => d.dayIndex), 1);
      const msgNormDayOverride = normalized(originalMessage);
      const mExplicitDayNum = msgNormDayOverride.match(/\bngay\s*(\d+)\b/);
      let explicitDayFromMsg: number | undefined;
      if (mExplicitDayNum) {
        explicitDayFromMsg = parseInt(mExplicitDayNum[1], 10);
      } else if (/\b(ngay cuoi|hom cuoi|ngay ve|dem cuoi)\b/.test(msgNormDayOverride)) {
        explicitDayFromMsg = maxDay;
      } else if (/\b(ngay dau|hom dau|ngay dau tien)\b/.test(msgNormDayOverride)) {
        explicitDayFromMsg = 1;
      }
      const effectiveDay =
        explicitDayFromMsg ??
        action.dayIndex ??
        (/cuoi|sau cung/.test(normalized(action.target || "")) ? maxDay : (/dau|dau tien/.test(normalized(action.target || "")) ? 1 : undefined));
      if (explicitDayFromMsg) {
        action.dayIndex = explicitDayFromMsg;
        action.targetItemId = undefined;
      }

      // Giải mã đại từ anaphoric ("nó", "quán đó", "cái đó", "hoạt động đó", "cái này") hoặc truy vấn đắt nhất
      const targetNorm = normalized(action.target || "");
      const msgNorm = normalized(originalMessage);
      const isExplicitHotelMsg = /khach san|hotel|homestay|resort|nha nghi|luu tru/.test(msgNorm);
      const isExplicitFoodMsg = !isExplicitHotelMsg && /\b(quan an|nha hang|bua trua|bua toi|bua sang|an trua|an toi|an sang|mon an|quan)\b/.test(msgNorm);
      const isExplicitCafeMsg = !isExplicitHotelMsg && /\b(cafe|ca phe|coffee|tra sua)\b/.test(msgNorm);

      if (isExplicitHotelMsg) {
        action.targetCategory = "HOTEL";
        action.replacementCategory = "HOTEL";
      } else if (isExplicitFoodMsg && !action.targetCategory) {
        action.targetCategory = "RESTAURANT";
      }

      // Kiểm tra nếu user chọn theo số thứ tự từ danh sách gợi ý trước đó ("thay bằng cái đầu tiên", "cái số 2")
      const mOrdinal = msgNorm.match(/(?:cai|diem|quan|khach san|nha hang)\s*(dau tien|thu nhat|so 1|thu 1|thu hai|so 2|thu 2|thu ba|so 3|thu 3)/);
      if (mOrdinal) {
        const ordMap: Record<string, number> = {
          "dau tien": 1, "thu nhat": 1, "so 1": 1, "thu 1": 1,
          "thu hai": 2, "so 2": 2, "thu 2": 2,
          "thu ba": 3, "so 3": 3, "thu 3": 3,
        };
        const ordIdx = ordMap[mOrdinal[1]] ?? 1;
        const lastAssistant = [...history].reverse().find((h) => h.role === "assistant")?.content || "";
        const listRegex = new RegExp(`(?:^|\\n)\\s*${ordIdx}\\.\\s*([^—\\n(]+)`, "m");
        const listMatch = lastAssistant.match(listRegex);
        if (listMatch && listMatch[1]) {
          action.replacement = listMatch[1].trim();
          const lastNorm = normalized(lastAssistant);
          if (/khach san|luu tru|\/dem/.test(lastNorm)) {
            action.targetCategory = "HOTEL";
            action.replacementCategory = "HOTEL";
            action.target = "khách sạn hiện tại";
            action.targetItemId = undefined;
            action.scope = action.scope || "ALL_TRIP";
          }
        }
      }

      const isPronounTarget = /^(no|cai do|quan do|diem do|cho do|hoat dong do|cai nay|cai khac|quan khac|mon khac)$/.test(targetNorm);
      const isAmbiguousWildcardTarget =
        !action.target ||
        action.target === "bất kỳ" ||
        action.targetSelectionMode === "any_compatible" ||
        /^(bat ky|bat cu|cai nao|cho nao|nao do|cung duoc|tuy y)$/.test(targetNorm);
      const isCostTarget =
        /dat nhat|mac nhat|cao nhat/.test(targetNorm) ||
        /cai dat nhat|quan dat nhat|diem dat nhat|hoat dong dat nhat/.test(msgNorm) ||
        /dat nhat|mac nhat|cao nhat/.test(normalized(action.reason || ""));

      // Nếu người dùng yêu cầu thay hoạt động đắt nhất / chi phí cao nhất
      if (isCostTarget) {
        const nonHotel = allItems.filter((i) => (i.category || i.place?.category) !== "HOTEL");
        if (nonHotel.length) {
          const sorted = [...nonHotel].sort((a, b) => getItemCost(b) - getItemCost(a));
          if (sorted[0]) {
            action.target = itemName(sorted[0]);
            action.targetItemId = sorted[0].id;
            action.dayIndex = sorted[0].dayIndex;
            action.targetSelectionMode = "specific";
          }
        }
      } else if (isPronounTarget || isAmbiguousWildcardTarget) {
        // 1. Chỉ lấy địa điểm trong tin nhắn trước của trợ lý NẾU cùng loại hình (category) và cùng ngày (nếu có)
        const lastAssistant = [...history].reverse().find((h) => h.role === "assistant")?.content || "";
        const requiredCat = action.targetCategory || (isExplicitHotelMsg ? "HOTEL" : isExplicitFoodMsg ? "RESTAURANT" : undefined);
        const mentionedMatches = allItems
          .filter((it) => {
            const itCat = it.category || it.place?.category;
            if (requiredCat && itCat !== requiredCat) return false;
            if (!requiredCat && itCat === "HOTEL") return false;
            if (effectiveDay && it.dayIndex !== effectiveDay) return false;
            const itName = itemName(it);
            return itName && itName.length >= 3 && lastAssistant.toLowerCase().includes(itName.toLowerCase());
          })
          .sort((a, b) => itemName(b).length - itemName(a).length);
        const mentioned = mentionedMatches[0];

        if (mentioned) {
          action.target = itemName(mentioned);
          action.targetItemId = mentioned.id;
          action.dayIndex = mentioned.dayIndex;
          action.targetSelectionMode = "specific";
        } else if (isPronounTarget || !action.target) {
          // 2. Nếu không tìm thấy trong lời thoại, ưu tiên chọn hoạt động có chi phí cao nhất nếu liên quan đến đắt nhất / đổi rẻ hơn
          const isAboutCost = /dat nhat|mac nhat|cao nhat|re hon|it ton|tiet kiem/.test(msgNorm + " " + normalized(action.reason || ""));
          const nonHotel = allItems.filter((i) => (i.category || i.place?.category) !== "HOTEL");
          if (!isExplicitHotelMsg && !requiredCat && isAboutCost && nonHotel.length) {
            const sorted = [...nonHotel].sort((a, b) => getItemCost(b) - getItemCost(a));
            if (sorted[0]) {
              action.target = itemName(sorted[0]);
              action.targetItemId = sorted[0].id;
              action.dayIndex = sorted[0].dayIndex;
              action.targetSelectionMode = "specific";
            }
          }
        }
      }

      // Xử lý khi người dùng phản hồi tiếp nối gợi ý của trợ lý ("thay bằng nó đi", "lấy quán đó đi", "đổi thành cái đó đi")
      const isFollowUpSuggested = /thay bang no|thay bang cai do|doi thanh cai do|lay quan do|chon cai do|chuyen sang cai do/.test(msgNorm);
      if (isFollowUpSuggested) {
        const lastAssistant = [...history].reverse().find((h) => h.role === "assistant")?.content || "";
        const mSuggested =
          lastAssistant.match(/(?:thay bằng|gợi ý.*thay bằng|thay thế bằng)\s*["“](.+?)["”]/i) ||
          lastAssistant.match(/thay bằng\s+([A-ZÀ-Ỹ][\w\s]+?)(?:\s+với giá|\s+khoảng|[.,!]|$)/i);
        if (mSuggested) {
          action.replacement = mSuggested[1].trim();
        }
      }

      // Tự động nhận diện thay đại / bất kỳ và tự sửa lỗi inversion
      const isWildcard =
        action.targetSelectionMode === "any_compatible" ||
        /dai|bat ky|bat cu|cai nao|cho nao|nao do|cung duoc|tuy y/.test(normalized(action.target || "")) ||
        /thay dai|thay bat ky|doi bat ky|bat ky cai nao/.test(msgNorm);

      if (isWildcard) {
        action.targetSelectionMode = "any_compatible";
        if (!action.replacement || action.replacement === action.target || /dai|bat ky|cai nao/.test(normalized(action.replacement))) {
          const mRepl = originalMessage.match(/(?:thành|sang|bằng|by)\s+(.+?)(?:\s+đi|\s+nào|\s+nhé|[.!?]|$)/i);
          if (mRepl) {
            action.replacement = mRepl[1].trim();
          } else if (action.target && !/dai|bat ky|cai nao/.test(normalized(action.target))) {
            action.replacement = action.target;
          }
        }
        action.target = "bất kỳ";
      } else {
        const exists = pickBestItem(allItems, action.target || "", effectiveDay);
        if (!exists) {
          const isGenericFood = /chay|cafe|tra sua|lau|nuong|pho|bun|com/.test(normalized(action.target || ""));
          if (isGenericFood && !isPronounTarget) {
            action.replacement = action.target;
            action.target = "bất kỳ";
            action.targetSelectionMode = "any_compatible";
          }
        }
      }

      const target = action.target || "";
      const effectiveHint = action.targetCategory || action.replacementCategory;
      const cand = pickBestItem(
        allItems,
        target,
        effectiveDay,
        effectiveHint,
        action.targetSelectionMode,
        action.replacement,
        action.targetCategory,
        action.timeSlot,
        action.targetItemId
      );
      if (!cand) {
        if (action.replacement && effectiveDay) {
          const addAction: EditAction = {
            action: "ADD",
            target: action.replacement,
            dayIndex: effectiveDay,
          };
          const addPreview = await previewItineraryEdit(tripId, addAction, originalMessage);
          if (addPreview.canApply) {
            return {
              ...addPreview,
              message: `Lịch trình Ngày ${effectiveDay} chưa có hoạt động buổi tối để thay thế. Tôi đề xuất **thêm "${addPreview.action.target || action.replacement}"** vào khung giờ 20:00 Ngày ${effectiveDay} (trước giờ về khách sạn). Bạn có xác nhận thêm không?`,
              summary: addPreview.summary,
            };
          }
        }
        return {
          canApply: false,
          message: `Mình không tìm thấy hoạt động "${target}" trong lịch trình để thay thế.`,
          summary: "Không tìm thấy điểm thay thế",
          action,
        };
      }

      // Kiểm tra xem địa điểm thay thế người dùng yêu cầu có trùng với các địa điểm đang có trong lịch trình không (chỉ áp dụng khi yêu cầu tên địa điểm cụ thể, không áp dụng cho danh mục chung như cà phê, quán ăn)
      if (action.replacement && !action.allowDuplicate && !isGenericCategoryOrTerm(action.replacement)) {
        const replNorm = normalized(action.replacement);
        const existingDup = allItems.find((it) => {
          if (it.id === cand.id) return false;
          if (it.category === "HOTEL" || it.place?.category === "HOTEL" || it.includedInPackage) {
            return false;
          }
          const nameNorm = normalized(itemName(it));
          return nameNorm === replNorm || (replNorm.length >= 8 && nameNorm.includes(replNorm));
        });
        if (existingDup) {
          return {
            canApply: false,
            message: `⚠️ Cảnh báo trùng lặp: Địa điểm "${itemName(existingDup)}" đã có trong lịch trình tại Ngày ${existingDup.dayIndex}. Vui lòng chọn địa điểm khác để tránh lặp lại.`,
            summary: "Địa điểm đã có trong lịch trình",
            action,
          };
        }
      }

      const usedIds = new Set(allItems.map((i) => i.placeId).filter(Boolean));
      const replNorm = normalized(action.replacement || target);
      const rawTokens = replNorm.split(/\s+/).filter((t) => t.length >= 2);
      const specificTokens = rawTokens.filter((t) => !GENERIC_REPLACE_WORDS.has(t));
      const isGenericRequest = specificTokens.length === 0;

      // Ưu tiên category hint từ chính action.replacement hoặc Schema LLM trước
      const ownCategory = cand.category || cand.place?.category || null;
      const isCandRestaurant = ownCategory === "RESTAURANT";
      const candPlaceName = itemName(cand);
      const isCandCafe = /cafe|ca phe|tra sua|quan nuoc/.test(normalized(candPlaceName));
      const isHotel =
        (action.targetCategory === "HOTEL" && (!action.replacementCategory || action.replacementCategory === "HOTEL")) ||
        action.replacementCategory === "HOTEL" ||
        /khach san|hotel|homestay|resort|nha nghi/.test(replNorm) ||
        /khach san|hotel|homestay|resort|nha nghi/.test(normalized(target));
      const hint = isHotel
        ? "HOTEL"
        : (action.replacementCategory || (isGenericRequest ? ownCategory : undefined));
      const explicitHint = !isGenericRequest && hint ? hint : undefined;
      const targetCategory = action.replacementCategory || (isHotel ? "HOTEL" : (explicitHint ? (explicitHint as any) : (isCandRestaurant ? "RESTAURANT" : (action.targetCategory || (hint as any)))));
      const targetTags = action.replacementTags || [];
      const hintArray = Array.isArray(hint) ? hint : (hint ? [hint] : undefined);
      const origNorm = normalized(originalMessage);
      const isChay = !isHotel && (replNorm.includes("chay") || targetTags.some((t: string) => t.includes("chay")));

      // Tiêu chí tìm kiếm do Agent quyết định hoặc trích xuất từ câu nói
      const effectiveCriteria: PlaceSearchCriteria = {
        ...(action.searchCriteria || parseSearchCriteria(undefined, originalMessage)),
      };
      if (isHotel) effectiveCriteria.category = "HOTEL";
      else if (targetCategory && !effectiveCriteria.category) effectiveCriteria.category = targetCategory as any;

      if (targetTags.length > 0 && !effectiveCriteria.tags?.length) {
        effectiveCriteria.tags = targetTags;
      }
      if (action.excludeKeywords?.length && !effectiveCriteria.excludeKeywords?.length) {
        effectiveCriteria.excludeKeywords = action.excludeKeywords;
      }

      // "rẻ hơn" hoặc "đắt hơn" hoặc yêu cầu giá trần/sàn
      const wantsCheaper = /re hon|it ton|tiet kiem|gia thap|hoi dat|dat qua|mac qua/.test(origNorm) || action.replacementTags?.includes("cheaper");
      const wantsMoreExpensive = !wantsCheaper && /dat hon|mac hon|cao hon|sang hon|cao cap hon|xin hon/.test(origNorm);
      // Nếu user không hề yêu cầu rẻ hơn mà LLM tự đặt PRICE_ASC -> đổi sang RATING_DESC để chọn quán ngon
      if (!wantsCheaper && effectiveCriteria.sortBy === "PRICE_ASC") {
        effectiveCriteria.sortBy = "RATING_DESC";
      }
      const directCostPrev = (typeof cand.estimatedCostVnd === "number" && cand.estimatedCostVnd > 0) ? cand.estimatedCostVnd : 0;
      const placeCostPrev = (cand.place?.avgPriceVnd && cand.place.avgPriceVnd > 0) ? cand.place.avgPriceVnd : 0;
      const originalCost = directCostPrev > 0 ? directCostPrev : placeCostPrev;

      // Bóc tách mức giảm giá mục tiêu nếu người dùng nói "rẻ hơn tầm 200k"
      const mDelta = origNorm.match(/re hon\s*(?:tam|khoang|gan)?\s*(\d+(?:[.,]\d+)?)\s*(k|nghin|ngan|tr|trieu)?/);
      let targetIdealPrice: number | null = null;
      if (mDelta && originalCost > 0) {
        const rawNum = parseFloat(mDelta[1].replace(",", "."));
        const unit = mDelta[2] || (rawNum < 1000 ? "k" : "");
        const deltaVnd = (unit === "tr" || unit === "trieu") ? rawNum * 1_000_000 : unit ? rawNum * 1_000 : rawNum;
        if (deltaVnd > 0 && deltaVnd < originalCost) {
          targetIdealPrice = originalCost - deltaVnd;
        }
      }

      if (wantsCheaper && originalCost > 0) {
        effectiveCriteria.maxPriceVnd = effectiveCriteria.maxPriceVnd
          ? Math.min(effectiveCriteria.maxPriceVnd, originalCost - 1)
          : originalCost - 1;
      } else if (wantsCheaper && originalCost <= 0 && !effectiveCriteria.maxPriceVnd) {
        if (isHotel) {
          effectiveCriteria.sortBy = "PRICE_ASC";
        } else {
          return {
            canApply: false,
            message: `Mình chưa có chi phí của "${candPlaceName}" nên không thể cam kết một lựa chọn rẻ hơn.`,
            summary: "Thiếu dữ liệu chi phí",
            action,
          };
        }
      }

      if (wantsMoreExpensive && originalCost > 0) {
        effectiveCriteria.minPriceVnd = effectiveCriteria.minPriceVnd
          ? Math.max(effectiveCriteria.minPriceVnd, originalCost + 1)
          : originalCost + 1;
        effectiveCriteria.sortBy = "PRICE_DESC";
      } else if (wantsMoreExpensive) {
        effectiveCriteria.sortBy = "PRICE_DESC";
      }

      // Tọa độ tham chiếu nếu cand có tọa độ và người dùng chưa chỉ định landmark khác
      const refCoords = (cand.place?.latitude && cand.place?.longitude)
        ? { latitude: cand.place.latitude, longitude: cand.place.longitude }
        : null;

      let candidates = await retrievePlaces(trip.city, effectiveCriteria, {
        excludeIds: [...usedIds] as string[],
        referenceCoordinates: refCoords,
        take: 50,
      });

      if (candidates.length === 0) {
        const priceMsg = effectiveCriteria.maxPriceVnd ? ` dưới ${effectiveCriteria.maxPriceVnd.toLocaleString()}đ` : "";
        const nearMsg = effectiveCriteria.nearPlaceName ? ` gần ${effectiveCriteria.nearPlaceName}` : "";
        return {
          canApply: false,
          message: `Không tìm thấy địa điểm${priceMsg}${nearMsg} phù hợp trong dữ liệu ${trip.city}. Bạn hãy thử nới lỏng mức giá hoặc vị trí nhé.`,
          summary: "Không tìm thấy điểm phù hợp",
          action,
        };
      }

      // 1. Loại bỏ các địa điểm trùng món ăn / thương hiệu với điểm đang bị thay thế (tránh đổi từ lẩu gà lá é sang lẩu gà lá é khác)
      let eligibleCandidates = candidates.filter((p) => !isSameDishOrBrand(candPlaceName, p.name));
      if (eligibleCandidates.length === 0) {
        eligibleCandidates = candidates;
      }

      // Nếu quán cũ là Cà phê hoặc người dùng yêu cầu rõ "quán cà phê khác", "đổi cafe":
      // thì ưu tiên tuyệt đối tìm quán cà phê / trà / ngắm cảnh, KHÔNG BAO GIỜ đổi sang quán ăn, lẩu nướng hay rooftop bar
      const wantsCafe = !(/quan an|bua trua|bua toi|an trua|an toi/.test(origNorm)) && (isCandCafe || /cafe|ca phe|tra sua|quan nuoc/.test(replNorm) || /cafe|ca phe/.test(origNorm));
      const wantsMainMeal = /quan an|bua trua|bua toi|an trua|an toi|nha hang/.test(origNorm) && !/cafe|ca phe|coffee|tra sua/.test(origNorm);
      if (wantsCafe) {
        const cafeCandidates = eligibleCandidates.filter((p) => {
          const pn = normalized(p.name);
          const hasCafeTag = p.tags?.some((t: string) => /cafe|ca phe|tra|coffee/i.test(normalized(t)));
          return (pn.includes("cafe") || pn.includes("ca phe") || pn.includes("coffee") || hasCafeTag) && !pn.includes("bar") && !pn.includes("pub") && !pn.includes("nhau");
        });
        if (cafeCandidates.length > 0) {
          eligibleCandidates = cafeCandidates;
        }
      } else if (wantsMainMeal) {
        const mealCandidates = eligibleCandidates.filter((p) => {
          const pn = normalized(p.name);
          return !/^(cafe|ca phe|coffee|tra sua|tiem banh)/.test(pn) && !pn.includes("coffee") && !pn.includes("ca phe");
        });
        if (mealCandidates.length > 0) {
          eligibleCandidates = mealCandidates;
        }
      }

      // 2. Loại bỏ các địa điểm người dùng chê/ngán/không muốn ăn trong câu nói
      // VD: "gà lá é ngán lắm", "không phải gà lá é", "đừng ăn lẩu nữa"
      const mNegative = origNorm.match(/(?:khong phai|cho khong phai|chu khong phai|ngan|chan|dung an|khong an|khong muon an)\s+([a-z0-9\s]+?)(?:ay|nua|lam|nhe|di|co|[.,!?]|$)/i);
      if (mNegative) {
        const negKeyword = mNegative[1].trim();
        const negTokens = negKeyword.split(/\s+/).filter((t) => t.length >= 2 && !GENERIC_REPLACE_WORDS.has(t));
        if (negTokens.length > 0) {
          const filtered = eligibleCandidates.filter((p) => {
            const pNorm = normalized(p.name);
            return !negTokens.every((nt) => pNorm.includes(nt));
          });
          if (filtered.length > 0) eligibleCandidates = filtered;
        }
      }

      // 3. Loại bỏ các từ khóa do Tool-Calling Agent chỉ định (excludeKeywords)
      if (effectiveCriteria.excludeKeywords && effectiveCriteria.excludeKeywords.length > 0) {
        const excludes = effectiveCriteria.excludeKeywords.map((k) => normalized(k)).filter(Boolean);
        if (excludes.length > 0) {
          const filtered = eligibleCandidates.filter((p) => {
            const pNorm = normalized(p.name);
            return !excludes.some((ex) => pNorm.includes(ex));
          });
          if (filtered.length > 0) eligibleCandidates = filtered;
        }
      }

      const peopleCount = isHotel ? 1 : (trip.people || 1);

      if (effectiveCriteria.maxPriceVnd) {
        const cheaper = eligibleCandidates.filter((p) => ((p.avgPriceVnd ?? 0) * peopleCount) <= effectiveCriteria.maxPriceVnd!);
        if (cheaper.length > 0) eligibleCandidates = cheaper;
      }

      if (effectiveCriteria.minPriceVnd) {
        const pricier = eligibleCandidates.filter((p) => ((p.avgPriceVnd ?? 0) * peopleCount) >= effectiveCriteria.minPriceVnd!);
        if (pricier.length > 0) eligibleCandidates = pricier;
      }

      if (targetIdealPrice !== null) {
        const minReasonable = Math.max(40_000, targetIdealPrice * 0.45);
        const inRange = eligibleCandidates.filter((p) => {
          const totalP = (p.avgPriceVnd ?? 0) * peopleCount;
          return totalP >= minReasonable && totalP < originalCost;
        });
        if (inRange.length > 0) {
          eligibleCandidates = inRange;
        }
        eligibleCandidates = [...eligibleCandidates].sort((a, b) => {
          const pa = (a.avgPriceVnd ?? 0) * peopleCount;
          const pb = (b.avgPriceVnd ?? 0) * peopleCount;
          return Math.abs(pa - targetIdealPrice!) - Math.abs(pb - targetIdealPrice!) || (b.rating ?? 0) - (a.rating ?? 0);
        });
      }

      // Sau retrieval, để LLM cân nhắc trade-off giá/rating trong một shortlist
      // đã được backend đảm bảo cùng thành phố, đúng category và không trùng.
      const retrievedChoice = (isGenericRequest || wantsCheaper)
        ? await chooseRetrievedPlace(originalMessage, eligibleCandidates, {
            mustBeCheaperThan: wantsCheaper ? originalCost : undefined,
            originalName: candPlaceName,
          })
        : null;
      if (retrievedChoice) action.replacementPlaceId = retrievedChoice;

      let best: (typeof candidates)[number] | null = action.replacementPlaceId
        ? eligibleCandidates.find((place) => place.id === action.replacementPlaceId) ?? null
        : null;
      if (!best && isGenericRequest) {
        best = [...eligibleCandidates].sort(
          (a, b) => {
            if (targetIdealPrice !== null) {
              const pa = a.avgPriceVnd ?? 0;
              const pb = b.avgPriceVnd ?? 0;
              return Math.abs(pa - targetIdealPrice) - Math.abs(pb - targetIdealPrice) || (b.rating ?? 0) - (a.rating ?? 0);
            }
            return wantsCheaper
              ? (a.avgPriceVnd ?? Infinity) - (b.avgPriceVnd ?? Infinity) || (b.rating ?? 0) - (a.rating ?? 0)
              : (b.rating ?? 0) - (a.rating ?? 0) || (b.avgPriceVnd ?? 0) - (a.avgPriceVnd ?? 0);
          }
        )[0] ?? null;
      } else if (!best) {
        let bestScore = -1;
        for (const p of eligibleCandidates) {
          const ns = normalized(p.name);
          let score = 0;
          if (isChay && (ns.includes("chay") || p.description?.toLowerCase().includes("chay"))) {
            score += 5.0;
          }
          if (targetCategory && p.category === targetCategory) score += 2.0;
          if (targetTags.length > 0) {
            for (const tag of targetTags) {
              const tagNorm = normalized(tag);
              if (p.tags?.some((t: string) => normalized(t).includes(tagNorm)) || ns.includes(tagNorm)) {
                score += 3.0;
              }
            }
          }
          if (replNorm.includes("cho dem") && ns.includes("cho dem")) score += 4.0;
          if (ns.includes(replNorm) || replNorm.includes(ns)) score += 3.0;
          for (const t of specificTokens) {
            if (ns.includes(t)) score += 1.5;
          }
          if (hintArray && hintArray.includes(p.category)) score += 0.5;
          if (p.rating) score += Math.min(p.rating / 10, 0.3);
          if (wantsCheaper && originalCost > 0) score += Math.max(0, (originalCost - (p.avgPriceVnd ?? originalCost)) / originalCost) * 2;
          if (score > bestScore) {
            bestScore = score;
            best = p;
          }
        }
      }
      if (!best) {
        return {
          canApply: false,
          message: `Không tìm thấy địa điểm thay thế phù hợp trong dữ liệu ${trip.city}.`,
          summary: "Không tìm thấy điểm thay thế",
          action,
        };
      }
      if (isHotel && !action.scope) {
        return {
          canApply: false,
          message: "Bạn muốn đổi chỗ ở cho toàn bộ chuyến đi hay chỉ một đêm cụ thể? Nếu chỉ một đêm, bạn cho mình biết Ngày mấy nhé.",
          summary: "Cần xác định phạm vi đổi chỗ ở",
          action,
        };
      }
      if (isHotel && action.scope === "SINGLE_DAY" && !action.dayIndex) {
        return {
          canApply: false,
          message: "Bạn muốn đổi chỗ ở cho đêm nào? Bạn cho mình biết Ngày mấy nhé.",
          summary: "Cần xác định ngày đổi chỗ ở",
          action,
        };
      }
      const oldName = itemName(cand);
      const isWholeTripHotel = isHotel && action.scope === "ALL_TRIP";
      const displayPrice = best.avgPriceVnd ? best.avgPriceVnd * (isHotel ? 1 : (trip.people || 1)) : 0;
      const priceStr = displayPrice > 0 ? ` (~${displayPrice.toLocaleString()}đ${isHotel ? "/đêm" : ""})` : "";
      const cleanReason = action.reason
        ? action.reason.replace(/\bngày\s*\d+\b/gi, `Ngày ${cand.dayIndex}`)
        : "";
      const reasonSuffix = cleanReason ? `\n\n> 💡 *Lý do gợi ý:* ${cleanReason}` : "";
      const message = (isWholeTripHotel
        ? `Tôi đề xuất đổi nơi lưu trú từ **"${oldName}"** sang **"${best.name}"**${priceStr} cho toàn bộ chuyến đi. Bạn có xác nhận đổi không?`
        : `Tôi đề xuất thay thế **"${oldName}"** bằng **"${best.name}"**${priceStr} vào Ngày ${cand.dayIndex}. Bạn có xác nhận đổi không?`) + reasonSuffix;
      const summary = isWholeTripHotel
        ? `Đổi khách sạn ➔ "${best.name}" (Toàn bộ chuyến đi)`
        : `Thay "${oldName}" ➔ "${best.name}" (Ngày ${cand.dayIndex})`;
      return {
        canApply: true,
        message,
        summary,
        action: {
          ...action,
          targetItemId: cand.id,
          targetPlaceId: cand.placeId ?? undefined,
          target: oldName,
          dayIndex: isWholeTripHotel ? undefined : cand.dayIndex,
          replacementPlaceId: best.id,
        },
      };
    }

    case "ADD": {
      const target = action.target || stripActionWords(originalMessage);
      const dayIndex = action.dayIndex ?? trip.itineraryDays[0]?.dayIndex ?? 1;
      const day = trip.itineraryDays.find((d) => d.dayIndex === dayIndex);
      if (!day) {
        return {
          canApply: false,
          message: `Lịch trình không có Ngày ${dayIndex}.`,
          summary: "Ngày không tồn tại",
          action,
        };
      }

      // Kiểm tra trùng lặp với các địa điểm đang có trong lịch trình (chỉ áp dụng khi yêu cầu tên địa điểm cụ thể, không áp dụng cho danh mục chung như cà phê, quán ăn)
      if (target && !action.allowDuplicate && !isGenericCategoryOrTerm(target)) {
        const targetNorm = normalized(target);
        const existingDup = allItems.find((it) => {
          if (it.category === "HOTEL" || it.place?.category === "HOTEL" || it.includedInPackage) {
            return false;
          }
          const nameNorm = normalized(itemName(it));
          return nameNorm === targetNorm || (targetNorm.length >= 8 && nameNorm.includes(targetNorm));
        });
        if (existingDup) {
          return {
            canApply: false,
            message: `⚠️ Cảnh báo trùng lặp: Địa điểm "${itemName(existingDup)}" đã có trong lịch trình tại Ngày ${existingDup.dayIndex}. Bạn hãy chọn điểm đến khác nhé.`,
            summary: "Địa điểm đã có trong lịch trình",
            action,
          };
        }
      }
      const usedIds = action.allowDuplicate
        ? new Set<string>()
        : new Set(allItems.map((i) => i.placeId).filter(Boolean));
      const targetNorm = normalized(target);
      const tokens = targetNorm.split(/\s+/).filter((t) => t.length >= 3);
      const targetCategory = action.replacementCategory;
      const targetTags = action.replacementTags || [];

      const effectiveCriteria: PlaceSearchCriteria = {
        ...(action.searchCriteria || parseSearchCriteria(undefined, originalMessage)),
      };
      if (targetCategory && !effectiveCriteria.category) {
        effectiveCriteria.category = targetCategory as any;
      }
      if (targetTags.length > 0 && !effectiveCriteria.tags?.length) {
        effectiveCriteria.tags = targetTags;
      }
      if (action.excludeKeywords?.length && !effectiveCriteria.excludeKeywords?.length) {
        effectiveCriteria.excludeKeywords = action.excludeKeywords;
      }
      if (!effectiveCriteria.query && !isGenericCategoryOrTerm(target)) {
        effectiveCriteria.query = target;
      }

      let candidates = await retrievePlaces(trip.city, effectiveCriteria, {
        excludeIds: action.allowDuplicate ? [] : ([...usedIds] as string[]),
        take: 50,
      });

      // previewAdd return:
      if (candidates.length === 0) {
        const priceMsg = effectiveCriteria.maxPriceVnd ? ` dưới ${effectiveCriteria.maxPriceVnd.toLocaleString()}đ` : "";
        const nearMsg = effectiveCriteria.nearPlaceName ? ` gần ${effectiveCriteria.nearPlaceName}` : "";
        return {
          canApply: false,
          message: `Không tìm thấy địa điểm${priceMsg}${nearMsg} phù hợp với "${target}" trong dữ liệu ${trip.city}.`,
          summary: "Không tìm thấy địa điểm",
          action,
        };
      }

      const lexicalMatches = candidates.filter((place) => {
        const haystack = `${normalized(place.name)} ${place.tags?.map(normalized).join(" ") || ""}`;
        return tokens.some((token) => haystack.includes(token));
      });
      if (lexicalMatches.length > 0) candidates = lexicalMatches;

      if (action.excludeKeywords && action.excludeKeywords.length > 0) {
        const excludes = action.excludeKeywords.map((k) => normalized(k)).filter(Boolean);
        if (excludes.length > 0) {
          const filtered = candidates.filter((p) => {
            const pNorm = normalized(p.name);
            return !excludes.some((ex) => pNorm.includes(ex));
          });
          if (filtered.length > 0) candidates = filtered;
        }
      }
      const retrievedChoice = await chooseRetrievedPlace(originalMessage, candidates, {});
      if (retrievedChoice) action.replacementPlaceId = retrievedChoice;
      let best: (typeof candidates)[number] | null = action.replacementPlaceId
        ? candidates.find((place) => place.id === action.replacementPlaceId) ?? null
        : null;
      let bestScore = 0;
      for (const p of best ? [] : candidates) {
        const ns = normalized(p.name);
        let score = 0;
        for (const t of tokens) if (ns.includes(t)) score += 0.4;
        if (targetCategory && p.category === targetCategory) score += 2.0;
        if (targetTags.length > 0) {
          for (const tag of targetTags) {
            const tagNorm = normalized(tag);
            if (p.tags?.some((t: string) => normalized(t).includes(tagNorm)) || ns.includes(tagNorm)) {
              score += 3.0;
            }
          }
        }
        if (targetNorm.includes("cho dem") && ns.includes("cho dem")) score += 3.0;
        if (ns.includes(targetNorm) || targetNorm.includes(ns)) score += 2.0;
        if (!p.items.length) score += 0.1;
        if (p.rating) score += Math.min(p.rating / 10, 0.2);
        if (score > bestScore) {
          bestScore = score;
          best = p;
        }
      }
      if (!best) {
        best =
          [...candidates].sort(
            (a, b) => (b.rating ?? 0) - (a.rating ?? 0) || (b.avgPriceVnd ?? 0) - (a.avgPriceVnd ?? 0)
          )[0] ?? null;
      }
      if (!best || (!action.replacementPlaceId && bestScore <= 0)) {
        return {
          canApply: false,
          message: `Mình chưa tìm được địa điểm khớp rõ với "${target}" trong dữ liệu ${trip.city}. Bạn có thể nêu lại tên hoặc chọn một gợi ý cụ thể không?`,
          summary: "Không tìm thấy địa điểm",
          action,
        };
      }
      const priceStr = best.avgPriceVnd ? ` (chi phí ước tính: ${best.avgPriceVnd.toLocaleString()}đ)` : "";
      const reasonSuffix = action.reason ? `\n\n> 💡 *Lý do gợi ý:* ${action.reason}` : "";
      return {
        canApply: true,
        message: `Tôi tìm thấy **"${best.name}"**${priceStr} rất phù hợp. Bạn có xác nhận thêm vào Ngày ${dayIndex} không?${reasonSuffix}`,
        summary: `Thêm "${best.name}" vào Ngày ${dayIndex}`,
        action: {
          ...action,
          target: best.name,
          dayIndex,
          replacementPlaceId: best.id,
        },
      };
    }

    default:
      return {
        canApply: false,
        message: "Chưa xác định được yêu cầu chỉnh sửa.",
        summary: "Không có thay đổi",
        action,
      };
  }
}

/** Chọn item khớp target nhất trong ngày được chỉ định (hoặc toàn lịch trình). */
/** Chọn item khớp target nhất; không khớp tên → theo category hint (VD "bữa trưa" →
 *  RESTAURANT khung 10-14h); target nói "đắt nhất" → lấy item chi phí cao nhất. */
function pickBestItem(
  items: Array<TripItemRow & { dayId: string; dayIndex: number }>,
  target: string,
  dayIndex?: number,
  hintCategory?: string | string[],
  targetSelectionMode?: "specific" | "any_compatible" | "user_select",
  replacement?: string,
  targetCategory?: PlaceCategory,
  timeSlot?: TimeSlot,
  targetItemId?: string
) {
  // 0. Nếu Agent chỉ định chính xác ID của item qua snapshot ([ID: ...]), kiểm tra khớp ngày/loại hình/khung giờ trước khi trả về
  if (targetItemId) {
    const exact = items.find((i) => i.id === targetItemId);
    if (exact) {
      const tNormCheck = normalized(target || "");
      const slotFromTarget: TimeSlot | undefined =
        timeSlot ||
        (/sang|breakfast/.test(tNormCheck)
          ? "MORNING"
          : /trua|lunch/.test(tNormCheck)
          ? "NOON"
          : /chieu|snack|xe/.test(tNormCheck)
          ? "AFTERNOON"
          : /toi|dinner|night/.test(tNormCheck)
          ? "EVENING"
          : undefined);
      const slotRangesCheck: Record<string, [number, number]> = {
        MORNING: [6, 10],
        NOON: [11, 14],
        AFTERNOON: [14, 17],
        EVENING: [17, 22],
        NIGHT: [19, 23],
      };
      const exactCat = exact.category || exact.place?.category;
      const isWrongHotel = targetCategory === "HOTEL" && exactCat !== "HOTEL" && !exact.includedInPackage;
      const isWrongSlot = (() => {
        if (!slotFromTarget || !slotRangesCheck[slotFromTarget]) return false;
        const h = parseInt((exact.startTime || "").slice(0, 2), 10);
        if (!Number.isFinite(h)) return false;
        const [minH, maxH] = slotRangesCheck[slotFromTarget];
        return h < minH || h > maxH;
      })();
      if (!isWrongHotel && !isWrongSlot && (!dayIndex || exact.dayIndex === dayIndex)) {
        return exact;
      }
    }
  }

  const scoped = dayIndex ? items.filter((i) => i.dayIndex === dayIndex) : items;
  const rawPool = scoped.length ? scoped : items;
  const targetNorm = normalized(target);

  // TUYỆT ĐỐI KHÔNG CHỌN KHÁCH SẠN / LƯU TRÚ trừ khi user nói rõ "khách sạn" / "hotel" / "lưu trú" hoặc targetCategory === "HOTEL"
  const isExplicitHotelTarget = targetCategory === "HOTEL" || /khach san|hotel|luu tru|homestay|resort|nha nghi/.test(targetNorm);
  const eligibleItems = isExplicitHotelTarget
    ? rawPool.filter((i) => (i.category || i.place?.category) === "HOTEL" || i.includedInPackage)
    : rawPool.filter((i) => (i.category || i.place?.category) !== "HOTEL" && !i.includedInPackage);

  const pool = eligibleItems.length
    ? eligibleItems
    : (isExplicitHotelTarget ? rawPool.filter((i) => (i.category || i.place?.category) === "HOTEL" || i.includedInPackage) : []);
  if (pool.length === 0) return null;

  // 0. "bất kỳ / thay đại" hoặc targetSelectionMode === "any_compatible"
  const isWildcard =
    targetSelectionMode === "any_compatible" ||
    /dai|bat ky|bat cu|cai nao|cho nao|cung duoc|tuy y/.test(targetNorm);

  if (isWildcard) {
    if (isExplicitHotelTarget) {
      return pool[0] || null;
    }
    const nonHotel = pool.filter((i) => (i.category || i.place?.category) !== "HOTEL");
    let candidateList = nonHotel.length ? nonHotel : pool;

    // Ưu tiên lọc theo khung giờ nếu được chỉ định (VD: ăn trưa -> 11:00..14:00)
    const effectiveSlot = timeSlot
      || (/sang|breakfast/.test(targetNorm) ? "MORNING"
      : /trua|lunch/.test(targetNorm) ? "NOON"
      : /chieu|snack|xe/.test(targetNorm) ? "AFTERNOON"
      : /toi|dinner|night/.test(targetNorm) ? "EVENING"
      : undefined);

    if (effectiveSlot) {
      const slotRanges: Record<string, [number, number]> = {
        MORNING: [6, 10],
        NOON: [11, 14],
        AFTERNOON: [14, 17],
        EVENING: [17, 22],
        NIGHT: [19, 23],
      };
      const [minH, maxH] = slotRanges[effectiveSlot] || [0, 23];
      const inSlot = candidateList.filter((i) => {
        const h = parseInt((i.startTime || "").slice(0, 2), 10);
        return Number.isFinite(h) && h >= minH && h <= maxH;
      });
      if (inSlot.length > 0) candidateList = inSlot;
    }

    const replText = replacement ? normalized(replacement) : "";
    const isFood =
      targetCategory === "RESTAURANT" ||
      hintCategory === "RESTAURANT" ||
      (Array.isArray(hintCategory) && hintCategory.includes("RESTAURANT")) ||
      /chay|an|com|quan|bun|pho|lau|nuong|banh|cafe|ca phe|uong/.test(replText);

    if (isFood) {
      const wantsCafeSlot = /cafe|ca phe|coffee|tra sua/.test(targetNorm + " " + replText);
      const restaurants = candidateList.filter((i) => (i.category || i.place?.category) === "RESTAURANT");
      if (restaurants.length > 0) {
        if (!wantsCafeSlot) {
          const nonCafe = restaurants.filter((i) => !/^(cafe|ca phe|coffee|tra sua)|coffee|ca phe/.test(normalized(itemName(i))));
          if (nonCafe.length > 0) return nonCafe[0];
        }
        return restaurants[0];
      }
    }

    const isActivity =
      hintCategory === "ACTIVITY" ||
      hintCategory === "ATTRACTION" ||
      (Array.isArray(hintCategory) && (hintCategory.includes("ACTIVITY") || hintCategory.includes("ATTRACTION")));
    if (isActivity) {
      const act = candidateList.find((i) => {
        const cat = i.category || i.place?.category;
        return cat === "ACTIVITY" || cat === "ATTRACTION";
      });
      if (act) return act;
    }

    // Nếu không có slot cùng loại, lấy slot đầu tiên phù hợp
    return candidateList[0] || null;
  }

  // 1. "đắt nhất / chi phí cao nhất" → max cost
  if (/cao nhat|dat nhat|mac nhat/.test(targetNorm)) {
    const sorted = [...pool].sort(
      (a, b) => getItemCost(b) - getItemCost(a)
    );
    return sorted[0] && getItemCost(sorted[0]) > 0 ? sorted[0] : null;
  }

  // 2. "hoạt động cuối / điểm cuối / cuối ngày / sau cùng" → lấy hoạt động cuối cùng trong ngày
  if (/cuoi|sau cung|last|toi muon/.test(targetNorm)) {
    const nonHotel = pool.filter((i) => (i.category || i.place?.category) !== "HOTEL");
    const candidateList = nonHotel.length ? nonHotel : pool;
    const sorted = [...candidateList].sort((a, b) => {
      if (b.order !== a.order) return b.order - a.order;
      return (b.startTime || "").localeCompare(a.startTime || "");
    });
    return sorted[0] || null;
  }

  // 3. "hoạt động đầu / điểm đầu / đầu ngày / đầu tiên" → lấy hoạt động đầu tiên trong ngày
  if (/dau|dau tien|first|som nhat/.test(targetNorm)) {
    const nonHotel = pool.filter((i) => (i.category || i.place?.category) !== "HOTEL");
    const candidateList = nonHotel.length ? nonHotel : pool;
    const sorted = [...candidateList].sort((a, b) => {
      if (a.order !== b.order) return a.order - b.order;
      return (a.startTime || "").localeCompare(b.startTime || "");
    });
    return sorted[0] || null;
  }

  let best: (typeof items)[number] | null = null;
  let bestScore = 0;
  for (const it of pool) {
    const name = normalized(itemName(it));
    const s = scoreMatch(name.split(/\s+/), targetNorm);
    if (s > bestScore) {
      bestScore = s;
      best = it;
    }
  }
  if (bestScore >= 0.34) return best;
  if (targetSelectionMode === "specific") return null;

  // Fallback theo category và khung giờ (sáng / trưa / chiều / tối)
  const effectiveCat = targetCategory || hintCategory || (/an|quan|mon/.test(targetNorm) ? "RESTAURANT" : undefined);
  if (effectiveCat || timeSlot || /sang|trua|chieu|toi/.test(targetNorm)) {
    const byCat = effectiveCat
      ? pool.filter((i) => {
          const cat = i.category || i.place?.category;
          return Array.isArray(effectiveCat) ? effectiveCat.includes(cat as any) : cat === effectiveCat;
        })
      : pool;

    if (byCat.length) {
      // 1. Bữa sáng (06:00 - 10:00)
      if (timeSlot === "MORNING" || /sang|breakfast/.test(targetNorm)) {
        const inSlot = byCat.filter((i) => {
          const h = parseInt((i.startTime || "").slice(0, 2), 10);
          return Number.isFinite(h) && h >= 6 && h <= 10;
        });
        if (inSlot[0]) return inSlot[0];
      }
      // 2. Bữa trưa (11:00 - 14:00)
      if (timeSlot === "NOON" || /trua|lunch/.test(targetNorm)) {
        const inSlot = byCat.filter((i) => {
          const h = parseInt((i.startTime || "").slice(0, 2), 10);
          return Number.isFinite(h) && h >= 11 && h <= 14;
        });
        if (inSlot[0]) return inSlot[0];
      }
      // 3. Buổi chiều / ăn xế (14:00 - 17:00)
      if (timeSlot === "AFTERNOON" || /chieu|snack|xe/.test(targetNorm)) {
        const inSlot = byCat.filter((i) => {
          const h = parseInt((i.startTime || "").slice(0, 2), 10);
          return Number.isFinite(h) && h >= 14 && h <= 17;
        });
        if (inSlot[0]) return inSlot[0];
      }
      // 4. Bữa tối / hoạt động tối (17:00 - 22:00)
      if (timeSlot === "EVENING" || timeSlot === "NIGHT" || /toi|dinner|night/.test(targetNorm)) {
        const inSlot = byCat.filter((i) => {
          const h = parseInt((i.startTime || "").slice(0, 2), 10);
          return Number.isFinite(h) && h >= 17 && h <= 22;
        });
        if (inSlot[0]) return inSlot[0];
      }

      return byCat[0];
    }
  }
  return null;
}
