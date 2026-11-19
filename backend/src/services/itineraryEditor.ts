/**
 * Itinerary Editor — Phân loại & thực thi ý định chỉnh sửa lịch trình từ NL.
 *
 * - classifyEditIntent: LLM phân loại (fallback rule-based khi LLM offline)
 *   → EditAction { ADD | REMOVE | REPLACE | REOPTIMIZE_ROUTE | ADJUST_BUDGET }
 * - applyItineraryEdit: thực thi DETERMINISTIC trên DB (không dùng LLM) —
 *   closed-world: chỉ chọn Place cùng thành phố, không bịa địa điểm.
 *
 * Không đổi place assignment của pipeline gốc; mọi thay đổi ghi thẳng vào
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
  | "NONE";

export type PlaceCategory = "HOTEL" | "RESTAURANT" | "ATTRACTION" | "ACTIVITY";
export type EditScope = "ALL_TRIP" | "SINGLE_DAY" | "SINGLE_SLOT";
export type TimeSlot = "MORNING" | "NOON" | "AFTERNOON" | "EVENING" | "NIGHT";

export interface EditAction {
  action: EditActionType;
  /** ID chính xác của ItineraryItem trong DB nếu Agent đã chỉ định qua Tool Call (O(1) exact lookup) */
  targetItemId?: string;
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
  /** Diễn giải ngắn gọn lý do Agent đề xuất điều chỉnh */
  reason?: string;
  /** Câu hỏi bắt buộc khi AI chưa đủ chắc chắn để tạo thay đổi. */
  clarificationQuestion?: string;
  /** Độ tin cậy do bộ phân tích ý định trả về (0..1). */
  confidence?: number;
  /** LLM xác định câu hiện tại đang nói tiếp đề xuất đang chờ xác nhận. */
  usePendingTarget?: boolean;
}

/** Chuẩn hóa tiếng Việt để so khớp không phân biệt dấu/case. */
export function normalized(text: string): string {
  let s = (text ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/đ/g, "d")
    .trim();

  // Khắc phục các lỗi gõ nhanh / telex thường gặp
  s = s
    .replace(/\bdcho\b/g, "cho")
    .replace(/\bdme\b/g, "dem")
    .replace(/\bngya\b/g, "ngay")
    .replace(/\bngsy\b/g, "ngay")
    .replace(/\bcuyoi\b/g, "cuoi")
    .replace(/\bkhasch\b/g, "khach")
    .replace(/\bquasn\b/g, "quan");

  return s;
}

/** "2 triệu" / "500k" / "3000000" → VND; không thấy số → null. */
export function parseVnd(message: string): number | null {
  const norm = normalized(message);
  const raw = norm.replace(/\./g, "");
  let m = raw.match(/(\d+(?:,\d+)?)\s*(trieu|tr|t)\b/);
  if (m) return Math.round(parseFloat(m[1].replace(",", ".")) * 1_000_000);
  m = raw.match(/(\d+(?:,\d+)?)\s*(k|nghin|ngan)\b/);
  if (m) return Math.round(parseFloat(m[1].replace(",", ".")) * 1_000);
  m = raw.match(/\b(\d{4,9})\b/);
  if (m) return parseInt(m[1], 10);
  return null;
}

/** Mutations phải được người dùng yêu cầu trực tiếp; câu hỏi không được tự sửa lịch. */
export function hasExplicitEditRequest(message: string): boolean {
  const norm = normalized(message);
  // "cái nào đắt nhất", "quán nào rẻ nhất" là câu hỏi tìm thông tin, không phải lệnh sửa đổi
  if (/(?:cai\s+nao|quan\s+nao|diem\s+nao|hoat\s+dong\s+nao).*(?:dat|mac|re|cao\s+nhat)/i.test(norm)) {
    // Chỉ là lệnh sửa nếu có từ hành động rõ ràng như "xóa cái đắt nhất", "bớt cái đắt nhất"
    if (!/\b(?:bo|bot|xoa|huy|thay|doi)\b/.test(norm)) return false;
  }
  const hasAction = /\b(?:them|add|bo|bot|xoa|huy|thay|doi|chuyen|dieu chinh|dat|giam|tang|toi uu|sap xep)\b/.test(norm);
  if (/^(?:cai|hoat dong|dia diem|quan).*(?:nao|nhat)\b/.test(norm) && !hasAction) return false;
  return hasAction;
}

export function peopleFrom(message: string): number | undefined {
  const m = normalized(message).match(/\b(\d{1,2})\s*(?:nguoi|khach)\b/);
  const value = m ? Number(m[1]) : NaN;
  return Number.isInteger(value) && value > 0 && value <= 100 ? value : undefined;
}

/** Phân biệt "thêm 1 người nữa" (cộng thêm) vs "đổi thành 3 người" (tuyệt đối). */
export function isAdditivePeopleRequest(message: string): boolean {
  const norm = normalized(message);
  return /\bthem\s+\d+\s*(?:nguoi|khach)\b/.test(norm);
}

/** Trích xuất số ngày từ yêu cầu thay đổi thời lượng: "3 ngày 2 đêm" → 3, "thêm 1 ngày" → 1. */
export function daysFromDuration(message: string): number | undefined {
  const norm = normalized(message);
  // "3 ngày 2 đêm" hoặc "đổi thành 3 ngày"
  const m = norm.match(/\b(\d{1,2})\s*(?:ngay|dem)\s*(?:\d{1,2}\s*(?:dem|ngay))?/);
  const value = m ? Number(m[1]) : NaN;
  return Number.isInteger(value) && value > 0 && value <= 30 ? value : undefined;
}

/** Phân biệt "thêm 1 ngày nữa" (cộng thêm) vs "đổi thành 3 ngày" (tuyệt đối). */
export function isAdditiveDaysRequest(message: string): boolean {
  const norm = normalized(message);
  return /\bthem\s+\d+\s*(?:ngay|dem)\b/.test(norm);
}

/** Phát hiện yêu cầu bớt ngày: "bớt ngày cuối", "bỏ ngày cuối", "giảm 1 ngày". */
export function isRemoveDaysRequest(message: string): boolean {
  const norm = normalized(message);
  return /(?:bot|bo|xoa|giam|huy)\s+(?:\d+\s*)?(?:ngay|dem)/.test(norm) ||
         /(?:bot|giam)\s+\d+\s*(?:ngay|dem)/.test(norm);
}

/** Đọc "21h đến 22h", "21:00-22:00" thành một khoảng giờ chuẩn. */
function timeRangeFrom(message: string): string | undefined {
  const norm = normalized(message);
  const m = norm.match(/\b(\d{1,2})(?::(\d{2})|h(\d{2})?)?\s*(?:-|–|den|toi)\s*(\d{1,2})(?::(\d{2})|h(\d{2})?)?\b/);
  if (!m) return undefined;
  const [sh, sm, eh, em] = [Number(m[1]), Number(m[2] || m[3] || 0), Number(m[4]), Number(m[5] || m[6] || 0)];
  if (sh > 23 || eh > 23 || sm > 59 || em > 59) return undefined;
  const pad = (v: number) => String(v).padStart(2, "0");
  return `${pad(sh)}:${pad(sm)} - ${pad(eh)}:${pad(em)}`;
}

function timeTargetFrom(message: string): string {
  const trailingTarget = message.match(/\b(?:cho|cua)\s+(.+)$/i)?.[1]?.trim();
  // Chỉ coi là "cho <địa điểm>" khi cụm này đứng SAU khoảng giờ.
  if (trailingTarget && /\d{1,2}(?:\s*[:h]\s*\d{0,2})?\s*(?:-|–|den|toi)\s*\d{1,2}.*\b(?:cho|cua)\b/i.test(message)) {
    return trailingTarget.replace(/\b(?:ngày|ngay)\s*\d+|\b(?:ngày|ngay|đêm|dem|hôm|hom)\s*(?:cuối|cuoi)\b/gi, "").replace(/\s+/g, " ").trim();
  }
  return message
    .replace(/\b(?:doi|chuyen|dieu\s*chinh|sua|set)\s+(?:gio|thoi\s*gian)\s*/i, "")
    // Phần sau "thành" là giờ mới, không phải tên hoạt động.
    .replace(/\b(?:thành|thanh|sang|vào|vao|lúc|luc)\b[\s\S]*$/i, "")
    .replace(/\b(?:ngay\s*\d+|ngay\s*cuoi|dem\s*cuoi|hom\s*cuoi)\b/gi, "")
    .replace(/^\s*cho\s+/i, "")
    .replace(/\s+/g, " ").trim();
}

/**
 * Kiểm tra câu nói có phải là câu hỏi thông tin, xin lời khuyên / tư vấn
 * hay hỏi về tính năng hệ thống (không phải là lệnh chỉnh sửa lịch trình).
 */
export function isQuestionOrConsultation(message: string): boolean {
  const norm = normalized(message);

  // 0. Câu hỏi tìm hiểu chi phí / cực trị (Superlative & Cost Queries)
  // VD: "cái nào đắt nhất", "quán nào đắt nhất", "cái nào rẻ nhất", "điểm nào tốn tiền nhất" -> Thuần túy là câu hỏi, KHÔNG ĐƯỢC sửa lịch
  if (/(?:cai\s+nao|quan\s+nao|diem\s+nao|hoat\s+dong\s+nao|cho\s+nao).*(?:dat\s+nhat|mac\s+nhat|re\s+nhat|cao\s+nhat|ton\s+nhat|nhieu\s+tien\s+nhat|it\s+tien\s+nhat)/i.test(norm) ||
      /^(?:cai\s+nao|quan\s+nao)\s+(?:dat|mac|re|ton\s+kem)(?:\s+nhat)?$/i.test(norm)) {
    return true;
  }

  // 1. Câu hỏi xin lời khuyên / đánh giá tính hợp lý (Consultative Advice)
  // VD: "có hợp lý không nhỉ", "có nên đi chợ đêm không", "nên đi đâu", "ăn gì ngon"
  if (/(?:co\s+hop\s+ly\s+khong|hop\s+ly\s+khong|co\s+nen\b|nen\s+di\b|nen\s+an\b|nen\s+o\b|on\s+khong|co\s+on\s+khong|co\s+phu\s+hop\s+khong|phu\s+hop\s+khong)/i.test(norm)) {
    return true;
  }

  // 2. Câu hỏi thông tin / kiến thức / địa lý / thời tiết / giá cả (Informational Query)
  // VD: "đà lạt ở miền nào vậy", "thời tiết đà lạt thế nào", "mấy giờ chợ đêm mở cửa", "giá vé bao nhiêu"
  if (/(?:o\s+mien\s+nao|mien\s+nao\s+vay|mien\s+nao\b|o\s+dau\s+vay|o\s+dau\b|thoi\s+tiet|khi\s+hau|may\s+gio|bao\s+nhieu\s+tien|gia\s+ve|gia\s+ca|bao\s+xa|cach\s+bao\s+xa|la\s+gi|la\s+ai|the\s+nao|ra\s+sao|tai\s+sao|vi\s+sao|khac\s+gi|so\s+sanh|thac\s+mac)\b/i.test(norm)) {
    return true;
  }

  // 3. Câu hỏi về khả năng / tính năng hệ thống (Feature / Capability Inquiry)
  // VD: "đổi hết toàn bộ lịch trình thành đà nẵng được không", "có đổi sang đà nẵng được không", "làm sao để..."
  if (/(?:duoc\s+khong|co\s+duoc\s+khong|duoc\s+chu|co\s+the\s+khong|lam\s+sao\s+de|co\s+chuc\s+nang|co\s+ho\s+tro)\b/i.test(norm)) {
    if (!/^(?:duoc|duoc nhe|duoc roi|ok|dong y)$/i.test(norm)) {
      return true;
    }
  }

  // 4. Câu hỏi xin gợi ý chung chung (Open-ended inquiry)
  // VD: "có gì vui không", "có gì ngon", "gợi ý vài quán", "cho mình hỏi", "tư vấn giúp"
  if (/(?:co\s+gi\s+vui|co\s+gi\s+ngon|co\s+gi\s+dep|cho\s+minh\s+hoi|tu\s+van\s+giup|cho\s+loi\s+khuyen|xin\s+y\s+kien)/i.test(norm)) {
    return true;
  }

  // 5. Câu chào hỏi / cảm ơn đơn thuần
  if (/^(?:chao|xin chao|hello|hi|alo|cam on|thanks|thank you|ok ban|hay qua|tuyet voi)[.!?,]?$/i.test(norm)) {
    return true;
  }

  return false;
}

/** Kiểm tra câu nói chỉ chứa mốc thời gian / từ đệm lấp lửng mà chưa có địa điểm hoặc hành động cụ thể */
export function isIncompleteTemporalMessage(message: string): boolean {
  const norm = normalized(message);
  // Nếu có từ chỉ địa điểm/hoạt động cụ thể thì không phải câu cụt
  if (/(?:cho dem|cho\b|cafe|ca phe|khach san|hotel|homestay|resort|quan|lau|nuong|banh|bun|pho|com|chua|thac|ho xuan huong|quang truong|bao tang|dinh|doi|lang biang|vuon hoa|ga da lat)/.test(norm)) {
    return false;
  }
  if (/(?:thay|doi|xoa|bo|bot|them|add|replace|remove|sang|thanh|bang)\b/.test(norm)) {
    return false;
  }
  const stripped = norm
    .replace(/\b(chac|chac la|tinh|du dinh|se|co the|nhi|nhe|ha|a|oi|da|vang|u|uh|thi|sao|nhu the nao|di|den|toi|mua|an|uong)\b/g, " ")
    .replace(/\b(ngay\s*\d{1,2}|ngay\s*cuoi|hom\s*cuoi|ngay\s*ve|dem\s*cuoi|toi\s*cuoi|ngay\s*dau|hom\s*dau|dem\s*dau|buoi\s*sang|buoi\s*trua|buoi\s*chieu|buoi\s*toi|dem|toi|sang|trua|chieu|ngay|hom)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  return stripped.length <= 2;
}

/** Số ngày/ngày trong lời nhắn: "ngày 2" → 2, "ngày cuối" / "đêm cuối" → maxDays, "ngày đầu" → 1. */
function dayIndexFrom(message: string, maxDays: number = 3): number | undefined {
  const norm = normalized(message);
  const m = norm.match(/ngay\s*(\d{1,2})/);
  if (m) {
    const n = parseInt(m[1], 10);
    return n >= 1 ? n : undefined;
  }
  if (/(ngay\s*cuoi|hom\s*cuoi|ngay\s*ve|dem\s*cuoi|toi\s*cuoi|sau\s*cung)/.test(norm)) {
    return maxDays;
  }
  if (/(ngay\s*dau|hom\s*dau|dem\s*dau|toi\s*dau|dau\s*tien)/.test(norm)) {
    return 1;
  }
  return undefined;
}

/** Rule-based fallback — chạy được khi LLM offline (Colab tắt, không có Gemini) hoặc LLM bị ảo giác. */
export function classifyByRules(message: string, maxDays: number = 3): EditAction {
  const norm = normalized(message);
  const dayIndex = dayIndexFrom(message, maxDays);

  // Phát hiện yêu cầu thay đổi số ngày: "thêm 1 ngày", "đổi thành 3 ngày 2 đêm", "bớt ngày cuối"
  if (isAdditiveDaysRequest(message)) {
    const addDays = daysFromDuration(message) || 1;
    return { action: "ADJUST_DAYS", newDays: maxDays + addDays };
  }
  if (isRemoveDaysRequest(message)) {
    const removeDays = daysFromDuration(message) || 1;
    return { action: "ADJUST_DAYS", newDays: Math.max(1, maxDays - removeDays) };
  }
  if (/(?:doi|chuyen|thanh|sang)\s+\d+\s*ngay/.test(norm) && !/\d+\s*nguoi/.test(norm)) {
    const days = daysFromDuration(message);
    if (days) return { action: "ADJUST_DAYS", newDays: days };
  }

  // Phát hiện yêu cầu thay đổi số người: "thêm 1 người nữa", "đổi thành 3 người"
  if (isAdditivePeopleRequest(message)) {
    const addPeople = peopleFrom(message) || 1;
    // Không biết số hiện tại ở đây → controller sẽ tính lại
    return { action: "ADJUST_PEOPLE", newPeople: addPeople };
  }

  const timeRange = timeRangeFrom(message);
  if (timeRange && /(?:doi|chuyen|dieu chinh|sua|set)\s+(?:gio|thoi gian)?|(?:gio|thoi gian).*(?:thanh|sang|vao|luc)/.test(norm)) {
    return { action: "ADJUST_TIME", target: timeTargetFrom(message) || "hoạt động này", dayIndex, newTimeRange: timeRange };
  }

  if (/(ngan sach|budget|gioi han chi phi)/.test(norm)) {
    const vnd = parseVnd(message);
    if (vnd) return { action: "ADJUST_BUDGET", newBudgetVnd: vnd, dayIndex };
  }
  if (/(sap xep|toi uu|lo trinh|tuan thu theo dia ly|khoang cach|thoi gian di chuyen)/.test(norm)) {
    return { action: "REOPTIMIZE_ROUTE", dayIndex };
  }
  const replace = norm.match(/(?:doi|thay|replace)\s+(.+?)\s+(?:thanh|sang|bang|by)\s+(.+)/);
  if (replace) {
    const rawTarget = replace[1].trim();
    const isWildcard = /dai|bat ky|bat cu|cai nao|cho nao|nao do|cung duoc|tuy y/.test(rawTarget);
    return {
      action: "REPLACE",
      target: isWildcard ? "bất kỳ" : rawTarget,
      replacement: replace[2].trim().replace(/\s+(?:di|nao|nhe|gium|giup)$/, ""),
      dayIndex,
      targetSelectionMode: isWildcard ? "any_compatible" : "specific",
    };
  }
  const hotelChange = norm.match(/(?:doi|thay|replace)\s+(?:qua\s+)?(khach san|hotel|homestay|resort|nha nghi)(?:\s+(?:khac|nao re hon|cao cap hon|dep hon))?/);
  if (hotelChange) {
    return {
      action: "REPLACE",
      target: "khách sạn",
      replacement: "khách sạn",
      dayIndex,
      targetSelectionMode: "any_compatible",
    };
  }
  if (/\b(bot|bo|xoa|huy|remove|delete|loai bo)\b/.test(norm)) {
    return { action: "REMOVE", target: stripActionWords(message), dayIndex };
  }
  if (/\b(them|add|ghe them|goi y|荐)\b/.test(norm)) {
    return { action: "ADD", target: stripActionWords(message), dayIndex };
  }

  // Phát hiện ý định đi tham quan/trải nghiệm cụ thể dù không có từ "đổi" hay "thêm"
  // VD: "chắc đêm ngày cuối đi chợ đêm mua ít quà lưu niệm nhỉ", "tối đi dạo hồ xuân hương", "tính đi chợ đêm mà"
  if (/cho dem|cho\b|ho xuan huong|quang truong|thac|chua|vuon hoa|ga da lat|lang biang|dinh|bao tang|cafe|ca phe/.test(norm)) {
    const isDesireToGo = /(?:di|ghe|tham quan|dao|choi|den|toi|tinh|muon|chac|uoc|thich)\b/.test(norm);
    if (isDesireToGo && !norm.includes("khong di") && !norm.includes("khong phai")) {
      let placeTarget = "chợ đêm";
      if (norm.includes("cho dem")) placeTarget = "chợ đêm";
      else if (norm.includes("ho xuan huong")) placeTarget = "Hồ Xuân Hương";
      else if (norm.includes("quang truong")) placeTarget = "Quảng trường Lâm Viên";
      else if (norm.includes("ga da lat")) placeTarget = "Ga Đà Lạt";
      else if (norm.includes("lang biang")) placeTarget = "Lang Biang";
      else if (norm.includes("thac")) placeTarget = "thác";
      else if (norm.includes("vuon hoa")) placeTarget = "vườn hoa";
      else if (norm.includes("cafe") || norm.includes("ca phe")) placeTarget = "quán cafe";

      const timeSlot: TimeSlot | undefined = /(dem|toi|night|dinner)/.test(norm)
        ? "NIGHT"
        : /(trua|lunch)/.test(norm)
        ? "NOON"
        : /(sang|morning)/.test(norm)
        ? "MORNING"
        : /(chieu|afternoon)/.test(norm)
        ? "AFTERNOON"
        : undefined;

      const effectiveCat = (/cho dem|cho\b|ho xuan huong|quang truong|thac|chua|vuon hoa|ga da lat|lang biang|dinh|bao tang/.test(placeTarget))
        ? "ATTRACTION"
        : (/chay|cafe|ca phe|lau|nuong|quan|an|mon/.test(placeTarget))
        ? "RESTAURANT"
        : undefined;

      return {
        action: "REPLACE",
        target: "bất kỳ",
        targetCategory: effectiveCat,
        replacement: placeTarget,
        replacementCategory: effectiveCat,
        dayIndex: dayIndex ?? maxDays,
        timeSlot,
        targetSelectionMode: "any_compatible",
        reason: `Đề xuất xếp "${placeTarget}" vào lịch trình Ngày ${dayIndex ?? maxDays} theo nguyện vọng của bạn.`,
      };
    }
  }

  return { action: "NONE" };
}

/** LLM phân loại với nhận thức đầy đủ Database Schema và Snapshot lịch trình (Augmented Tool-Calling Parser). */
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

QUY TẮC AN TOÀN QUAN TRỌNG:
- Hiểu viết tắt, không dấu và lỗi gõ nhỏ từ ngữ cảnh (vd "dme" có thể là "đêm"), nhưng KHÔNG tự đoán khi có từ hai hoạt động/ngày khớp.
- Nếu không xác định chắc chắn hoạt động, ngày, hoặc ý định: trả "general_chat", confidence < 0.75 và một clarificationQuestion ngắn. Không chọn đại hoạt động.
- Chỉ trích xuất nhu cầu mà khách đã nói; không bịa địa điểm, ngân sách hay thay thế.
- Câu hỏi, thắc mắc và so sánh chỉ dùng "general_chat", không tạo thay đổi lịch trình.
- Nếu lịch sử có "ĐỀ XUẤT ĐANG CHỜ" và khách nói tiếp bằng đại từ/rút gọn, đặt usePendingTarget=true. Câu hỏi mới không được dùng đề xuất chờ.

VÍ DỤ PHÂN BIỆT (hãy áp dụng theo nghĩa, không sao chép địa danh):
- "Cái hoạt động nào đắt nhất?" -> general_chat (đây là câu hỏi, không xóa/thay gì).
- "Bớt cái đắt nhất đi" -> propose_remove với targetName là hoạt động đắt nhất trong lịch trình (tra cứu snapshot).
- "Thêm Chợ Đêm vào tối ngày cuối" -> propose_add với query "Chợ Đêm", ngày cuối, không phải propose_replace.
- "Đổi lịch cho 3 người" -> propose_adjust_people với newPeople=3.
- "Thêm 1 người nữa" -> propose_adjust_people với newPeople = SỐ NGƯỜI HIỆN TẠI + 1 (tra cứu snapshot).
- "Đặt ngân sách thành 9 triệu" -> propose_adjust_budget với newBudgetVnd=9000000.
- "Thêm 1 ngày nữa" -> propose_change_duration với newDays = SỐ NGÀY HIỆN TẠI + 1 (tra cứu snapshot).
- "Đổi thành 3 ngày 2 đêm" -> propose_change_duration với newDays=3.
- "Bớt ngày cuối đi" -> propose_change_duration với newDays = SỐ NGÀY HIỆN TẠI - 1 (tra cứu snapshot).

═══ BỘ CÔNG CỤ (TOOLS) BẠN CÓ QUYỀN GỌI ═══
1. propose_replace:
   Dùng khi người dùng muốn đổi/thay một hoạt động, hoặc khi người dùng nêu nguyện vọng muốn đi/ăn/ghé điểm cụ thể trong một buổi/ngày.
   - targetName: Tên hoạt động bị thay.
   - dayIndex: Ngày chứa hoạt động (1, 2, ...).
   - searchCriteria:
     + category: "HOTEL" | "RESTAURANT" | "ATTRACTION" | "ACTIVITY". (LƯU Ý: Nếu thay quán ăn thì category BẮT BUỘC là RESTAURANT, tuyệt đối không lấy ATTRACTION).
     + query: Điểm đến hoặc món ăn mới mong muốn (trích xuất CHÍNH XÁC từ lời du khách, tuyệt đối không tự bịa).
     + excludeKeywords: Mảng từ khóa CẦN LOẠI TRỪ (nếu khách chê ngán hoặc không muốn ăn).
     + preferredKeywords: Mảng từ khóa ưu tiên (trích xuất từ lời du khách nếu có).
     + timeSlot: "MORNING" | "NOON" | "AFTERNOON" | "EVENING" | "NIGHT".
   - scope: "ALL_TRIP" (nếu đổi khách sạn cho cả chuyến) hoặc "SINGLE_SLOT".
   - reason: Giải thích ngắn gọn lý do chọn phương án này dựa trên yêu cầu của du khách.

2. propose_add:
   Dùng khi người dùng muốn thêm một địa điểm/hoạt động mới vào lịch trình (hoặc khi khung giờ đó chưa có hoạt động nào).
   - dayIndex: Ngày muốn thêm vào (1, 2, ...).
   - searchCriteria:
     + category: "HOTEL" | "RESTAURANT" | "ATTRACTION" | "ACTIVITY".
     + query: Tên điểm đến hoặc trải nghiệm muốn thêm (trích xuất từ lời khách).
     + preferredKeywords: Mảng từ khóa hỗ trợ.
     + timeSlot: "MORNING" | "NOON" | "AFTERNOON" | "EVENING" | "NIGHT".
   - reason: Giải thích ngắn gọn.

3. propose_remove:
   Dùng khi người dùng muốn bỏ bớt/xóa một hoạt động khỏi lịch trình.
   - targetName: Tên hoạt động.
   - dayIndex: Ngày chứa hoạt động.
   - reason: Lý do.

4. propose_reoptimize_route:
   Dùng khi người dùng muốn sắp xếp lại thứ tự các điểm theo cung đường ngắn nhất.
   - dayIndex: Số ngày (hoặc bỏ trống nếu tối ưu toàn chuyến).

5. propose_adjust_time:
   Dùng khi chỉ đổi giờ của một hoạt động, không đổi địa điểm.
   - targetName, dayIndex và newTimeRange (đúng dạng "HH:mm - HH:mm") là bắt buộc nếu đủ chắc chắn.

6. propose_adjust_budget:
   CHỈ DÙNG KHI người dùng NÓI RÕ RÀNG muốn thay đổi HẠN MỨC NGÂN SÁCH hoặc số tiền tối đa (ví dụ nói rõ các từ: "ngân sách", "hạn mức", "triệu", "vnd").
   ⚠️ TUYỆT ĐỐI KHÔNG dùng tool này khi người dùng nói về mua sắm, quà lưu niệm, hay ăn uống vặt.

7. propose_adjust_people:
   Dùng khi người dùng yêu cầu đổi số người đi.
   ⚠️ PHÂN BIỆT: "thêm 1 người nữa" = CỘNG THÊM (nếu hiện tại 2 người → newPeople = 3). "đổi thành 1 người" = TUYỆT ĐỐI (newPeople = 1).

8. propose_change_duration:
   Dùng khi người dùng muốn thêm hoặc bớt ngày trong chuyến đi, hoặc muốn xóa một ngày cụ thể (vd: "bỏ ngày 3").
   - newDays: SỐ NGÀY MỚI SAU KHI THAY ĐỔI.
   - targetDay: (Tùy chọn) Số thứ tự ngày cụ thể muốn xóa (ví dụ "bỏ ngày 3" -> targetDay: 3, newDays = hiện tại - 1).
   ⚠️ PHÂN BIỆT:
   + "thêm 1 ngày nữa" = CỘNG THÊM (nếu hiện tại 3 ngày -> newDays = 4).
   + "đổi thành 3 ngày 2 đêm" = TUYỆT ĐỐI (newDays = 3).
   + "bớt ngày cuối" / "bỏ 1 ngày" = BỚT (newDays = hiện tại - 1).
   + "bỏ ngày 3" / "xóa ngày 2" = BỚT NGÀY CỤ THỂ (targetDay = 3, newDays = hiện tại - 1).
   ⚠️ TUYỆT ĐỐI KHÔNG NHẦM "ngày" (duration) với "người" (people). "3 ngày" = thời lượng, "3 người" = số lượng du khách.

9. general_chat:
   Dùng khi tin nhắn chỉ là hỏi thăm, tư vấn du lịch, HỎI THÔNG TIN VỀ CHI PHÍ ("cái nào đắt nhất", "quán nào rẻ nhất"), HOẶC KHI CÂU NÓI DỞ DANG CHƯA ĐỦ Ý.

═══ NGUYÊN TẮC GIẢI MÃ Ý ĐỊNH VÀ THỜI GIAN ═══
- TRUY VẤN VỊ TRÍ & CHI PHÍ TƯƠNG ĐỐI:
  + "cái nào đắt nhất", "quán nào rẻ nhất", "điểm nào tốn kém nhất": BẮT BUỘC gọi tool "general_chat" để trả lời bằng văn bản cho du khách, TUYỆT ĐỐI KHÔNG gọi propose_replace hay propose_remove.
  + "bớt/xóa hoạt động chi phí cao nhất" hoặc "bỏ cái đắt nhất": Tra cứu trong [ẢNH CHỤP LỊCH TRÌNH THỰC TẾ HIỆN TẠI], tìm hoạt động có giá cao nhất, gán targetName là tên hoạt động đó, dayIndex tương ứng, và gọi tool "propose_remove".
  + "xóa hoạt động đầu ngày 1" hoặc "bỏ điểm đầu tiên": Tra cứu trong [ẢNH CHỤP LỊCH TRÌNH THỰC TẾ HIỆN TẠI], tìm hoạt động đầu tiên của Ngày 1, gán targetName là tên hoạt động đó, dayIndex = 1, và gọi tool "propose_remove".
  + "thêm X vào đêm/ngày Y": Nếu câu nói có từ "thêm" / "add" / "ghé thêm", BẮT BUỘC gọi tool "propose_add", TUYỆT ĐỐI KHÔNG tự ý gọi "propose_replace" làm mất hoạt động hiện có của khách.
  + "chợ đêm": category BẮT BUỘC là "ATTRACTION" hoặc "ACTIVITY", TUYỆT ĐỐI KHÔNG gán "RESTAURANT".
  + Thay quán cà phê: Nếu hoạt động bị thay là quán cà phê, quán thay thế BẮT BUỘC phải là cà phê hoặc điểm ngắm cảnh, KHÔNG được thay bằng lẩu/nướng.
  + "à thôi thay nó bằng cái khác đi" hoặc "hơi đắt cái nào rẻ hơn đi": Đây là phản hồi tiếp nối cho [ĐỀ XUẤT ĐANG CHỜ], BẮT BUỘC đặt usePendingTarget = true, gọi tool "propose_replace" với query = "rẻ hơn" hoặc "quán khác".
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
  "tool": "propose_replace" | "propose_add" | "propose_remove" | "propose_reoptimize_route" | "propose_adjust_time" | "propose_adjust_budget" | "propose_adjust_people" | "propose_change_duration" | "general_chat",
  "targetItemId"?: string,
  "targetName"?: string,
  "dayIndex"?: number,
  "targetDay"?: number,
  "searchCriteria"?: {
    "category": "HOTEL" | "RESTAURANT" | "ATTRACTION" | "ACTIVITY",
    "query": string,
    "excludeKeywords"?: string[],
    "preferredKeywords"?: string[],
    "timeSlot"?: "MORNING" | "NOON" | "AFTERNOON" | "EVENING" | "NIGHT"
  },
  "scope"?: "ALL_TRIP" | "SINGLE_DAY" | "SINGLE_SLOT",
  "newBudgetVnd"?: number,
  "newTimeRange"?: string,
  "newPeople"?: number,
  "newDays"?: number,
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

    // 1. Phân giải Tool Call từ Agent hiện đại
    if (raw && typeof raw.tool === "string") {
      if (raw.tool === "propose_replace") {
        const cat = allowedCats.includes(raw.searchCriteria?.category) ? raw.searchCriteria.category : undefined;
        return {
          action: "REPLACE",
          targetItemId: typeof raw.targetItemId === "string" ? raw.targetItemId : undefined,
          target: raw.targetName || raw.target || "bất kỳ",
          targetCategory: cat,
          replacement: raw.searchCriteria?.query || raw.replacement || "món khác",
          replacementCategory: cat,
          replacementTags: Array.isArray(raw.searchCriteria?.preferredKeywords) ? raw.searchCriteria.preferredKeywords.map(String) : undefined,
          excludeKeywords: Array.isArray(raw.searchCriteria?.excludeKeywords) ? raw.searchCriteria.excludeKeywords.map(String) : undefined,
          dayIndex: typeof raw.dayIndex === "number" ? raw.dayIndex : dayIndexFrom(message, maxDays),
          timeSlot: ["MORNING", "NOON", "AFTERNOON", "EVENING", "NIGHT"].includes(raw.searchCriteria?.timeSlot) ? raw.searchCriteria.timeSlot : undefined,
          scope: ["ALL_TRIP", "SINGLE_DAY", "SINGLE_SLOT"].includes(raw.scope) ? raw.scope : undefined,
          reason: typeof raw.reason === "string" ? raw.reason : undefined,
          usePendingTarget: raw.usePendingTarget === true,
          targetSelectionMode: raw.targetItemId ? "specific" : "any_compatible",
        };
      }
      if (raw.tool === "propose_add") {
        const cat = allowedCats.includes(raw.searchCriteria?.category) ? raw.searchCriteria.category : undefined;
        return {
          action: "ADD",
          target: raw.searchCriteria?.query || raw.target || stripActionWords(message),
          replacementCategory: cat,
          replacementTags: Array.isArray(raw.searchCriteria?.preferredKeywords) ? raw.searchCriteria.preferredKeywords.map(String) : undefined,
          excludeKeywords: Array.isArray(raw.searchCriteria?.excludeKeywords) ? raw.searchCriteria.excludeKeywords.map(String) : undefined,
          dayIndex: typeof raw.dayIndex === "number" ? raw.dayIndex : dayIndexFrom(message, maxDays),
          timeSlot: ["MORNING", "NOON", "AFTERNOON", "EVENING", "NIGHT"].includes(raw.searchCriteria?.timeSlot) ? raw.searchCriteria.timeSlot : undefined,
          reason: typeof raw.reason === "string" ? raw.reason : undefined,
          usePendingTarget: raw.usePendingTarget === true,
        };
      }
      if (raw.tool === "propose_remove") {
        return {
          action: "REMOVE",
          targetItemId: typeof raw.targetItemId === "string" ? raw.targetItemId : undefined,
          target: raw.targetName || raw.target || stripActionWords(message),
          dayIndex: typeof raw.dayIndex === "number" ? raw.dayIndex : dayIndexFrom(message, maxDays),
          reason: typeof raw.reason === "string" ? raw.reason : undefined,
          usePendingTarget: raw.usePendingTarget === true,
        };
      }
      if (raw.tool === "propose_reoptimize_route") {
        return {
          action: "REOPTIMIZE_ROUTE",
          dayIndex: typeof raw.dayIndex === "number" ? raw.dayIndex : dayIndexFrom(message, maxDays),
          reason: typeof raw.reason === "string" ? raw.reason : undefined,
          usePendingTarget: raw.usePendingTarget === true,
        };
      }
      if (raw.tool === "propose_adjust_time") {
        return {
          action: "ADJUST_TIME",
          targetItemId: typeof raw.targetItemId === "string" ? raw.targetItemId : undefined,
          target: typeof raw.targetName === "string" ? raw.targetName : undefined,
          dayIndex: typeof raw.dayIndex === "number" ? raw.dayIndex : dayIndexFrom(message, maxDays),
          newTimeRange: timeRangeFrom(message) || (typeof raw.newTimeRange === "string" ? raw.newTimeRange : undefined),
          confidence: typeof raw.confidence === "number" ? raw.confidence : undefined,
          usePendingTarget: raw.usePendingTarget === true,
        };
      }
      if (raw.tool === "propose_adjust_people") {
        // Nếu là "thêm X người" (additive), ưu tiên LLM trả newPeople đã tính cộng
        const directPeople = peopleFrom(message);
        const additive = isAdditivePeopleRequest(message);
        return {
          action: "ADJUST_PEOPLE",
          newPeople: additive
            ? (typeof raw.newPeople === "number" ? raw.newPeople : directPeople)
            : (directPeople || (typeof raw.newPeople === "number" ? raw.newPeople : undefined)),
          confidence: typeof raw.confidence === "number" ? raw.confidence : undefined,
        };
      }
      if (raw.tool === "propose_change_duration") {
        return {
          action: "ADJUST_DAYS",
          newDays: typeof raw.newDays === "number" ? raw.newDays : daysFromDuration(message),
          targetDay: typeof raw.targetDay === "number" ? raw.targetDay : undefined,
          confidence: typeof raw.confidence === "number" ? raw.confidence : undefined,
          reason: typeof raw.reason === "string" ? raw.reason : undefined,
        };
      }
      if (raw.tool === "propose_adjust_budget") {
        const hasBudgetKeywords = /(ngan sach|budget|han muc|gioi han chi phi|chi phi toi da|giam tien|tang tien|trieu|vnd|\btr\b|\bk\b)/.test(normalized(message));
        if (!hasBudgetKeywords) {
          console.warn(`[ItineraryEditor] Guard blocked hallucinated propose_adjust_budget for message: "${message}"`);
          return classifyByRules(message, maxDays);
        }
        return {
          action: "ADJUST_BUDGET",
          newBudgetVnd: parseVnd(message) || undefined,
          reason: typeof raw.reason === "string" ? raw.reason : undefined,
          usePendingTarget: raw.usePendingTarget === true,
        };
      }
      if (raw.tool === "general_chat") {
        return {
          action: "NONE",
          confidence: typeof raw.confidence === "number" ? raw.confidence : undefined,
          clarificationQuestion: typeof raw.clarificationQuestion === "string" ? raw.clarificationQuestion : undefined,
          usePendingTarget: raw.usePendingTarget === true,
        };
      }
    }

    // 2. Fallback cấu trúc Action nếu LLM trả về format cũ
    const allowed: EditActionType[] = ["ADD", "REMOVE", "REPLACE", "ADJUST_TIME", "ADJUST_PEOPLE", "ADJUST_DAYS", "REOPTIMIZE_ROUTE", "ADJUST_BUDGET", "NONE"];
    if (raw && allowed.includes(raw.action)) {
      if (raw.action === "ADJUST_BUDGET") {
        const hasBudgetKeywords = /(ngan sach|budget|han muc|gioi han chi phi|chi phi toi da|giam tien|tang tien|trieu|vnd|\btr\b|\bk\b)/.test(normalized(message));
        if (!hasBudgetKeywords) {
          return classifyByRules(message, maxDays);
        }
      }
      const isWildcard =
        raw.targetSelectionMode === "any_compatible" ||
        /dai|bat ky|bat cu|cai nao|cho nao|nao do|cung duoc|tuy y/.test(normalized(raw.target || message));
      return {
        action: raw.action,
        targetItemId: typeof raw.targetItemId === "string" ? raw.targetItemId : undefined,
        target: isWildcard ? "bất kỳ" : (typeof raw.target === "string" ? raw.target : undefined),
        targetCategory: allowedCats.includes(raw.targetCategory) ? raw.targetCategory : undefined,
        replacement: typeof raw.replacement === "string" ? raw.replacement : undefined,
        replacementCategory: allowedCats.includes(raw.replacementCategory) ? raw.replacementCategory : undefined,
        replacementTags: Array.isArray(raw.replacementTags) ? raw.replacementTags.map(String) : undefined,
        excludeKeywords: Array.isArray(raw.excludeKeywords) ? raw.excludeKeywords.map(String) : undefined,
        dayIndex: typeof raw.dayIndex === "number" ? raw.dayIndex : dayIndexFrom(message, maxDays),
        timeSlot: ["MORNING", "NOON", "AFTERNOON", "EVENING", "NIGHT"].includes(raw.timeSlot) ? raw.timeSlot : undefined,
        scope: ["ALL_TRIP", "SINGLE_DAY", "SINGLE_SLOT"].includes(raw.scope) ? raw.scope : undefined,
        newBudgetVnd: parseVnd(message) || undefined,
        newTimeRange: timeRangeFrom(message) || (typeof raw.newTimeRange === "string" ? raw.newTimeRange : undefined),
        newPeople: peopleFrom(message) || (typeof raw.newPeople === "number" ? raw.newPeople : undefined),
        newDays: daysFromDuration(message) || (typeof raw.newDays === "number" ? raw.newDays : undefined),
        targetDay: typeof raw.targetDay === "number" ? raw.targetDay : undefined,
        targetSelectionMode: isWildcard ? "any_compatible" : (raw.targetSelectionMode || "specific"),
        reason: typeof raw.reason === "string" ? raw.reason : undefined,
        confidence: typeof raw.confidence === "number" ? raw.confidence : undefined,
        usePendingTarget: raw.usePendingTarget === true,
      };
    }
  } catch {
    /* LLM offline → rule-based */
  }
  // Quy tắc chỉ là phương án dự phòng khi LLM không trả được kết quả hợp lệ.
  return classifyByRules(message, maxDays);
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

/** So khớp target với danh sách候选: chứa token (word) hoặc gần đúng sau chuẩn hóa. */
function scoreMatch(haystackTokens: string[], targetNorm: string): number {
  if (!targetNorm) return 0;
  const tokens = targetNorm.split(/\s+/).filter((t) => t.length >= 3);
  if (tokens.length === 0) return targetNorm.length >= 3 && haystackTokens.join(" ").includes(targetNorm) ? 1 : 0;
  let hits = 0;
  for (const t of tokens) if (haystackTokens.some((h) => h.includes(t) || t.includes(h))) hits++;
  return hits / tokens.length;
}


const GENERIC_REPLACE_WORDS = new Set([
  "khac", "quan", "diem", "mon", "bat", "ky", "nua", "nao", "dia", "di", "them"
]);

/** Nhận diện category theo từ khóa trong câu (dùng chung cho ADD/REPLACE). */
const CATEGORY_HINTS: Array<{ re: RegExp; category: string | string[] }> = [
  { re: /chay|quan chay|an chay|com chay|am thuc chay|thuan chay|rau cu/, category: "RESTAURANT" },
  { re: /an uong|quan an|nha hang|an trua|an toi|am thuc|bun|mi|banh|com|lau|nuong|bua (sang|trua|toi)/, category: "RESTAURANT" },
  { re: /cafe|ca phe|quan nuoc|do uong|tra sua/, category: "RESTAURANT" },
  { re: /khach san|luu tru|homestay|resort|hotel|villa/, category: "HOTEL" },
  { re: /tham quan|check.?in|diem tham|lang danh|bao tang|chua|bien|cho dem|cho\b|night market/, category: ["ATTRACTION", "ACTIVITY"] },
  { re: /trai nghiem|game|spa|tour|cheo|cam trai|săn may/, category: ["ACTIVITY", "ATTRACTION"] },
];
function categoryHint(text: string): string | string[] | undefined {
  const n = normalized(text);
  return CATEGORY_HINTS.find((h) => h.re.test(n))?.category;
}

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

/**
 * Tạo bản chụp cô đọng (Snapshot) của toàn bộ lịch trình
 * để truyền cho Tool-Calling Agent nhìn thấy trực tiếp.
 */
export function formatItinerarySnapshot(trip: any): string {
  if (!trip || !trip.itineraryDays?.length) return "(Chưa có dữ liệu lịch trình)";
  const lines: string[] = [];
  lines.push(`THÀNH PHỐ: ${trip.city || "Đà Lạt"} | THỜI LƯỢNG: ${trip.days || trip.itineraryDays.length} ngày | SỐ NGƯỜI: ${trip.people || 2} người`);
  if (trip.budgetCapVnd || trip.totalBudgetVnd) {
    const b = trip.budgetCapVnd || trip.totalBudgetVnd;
    lines.push(`HẠN MỨC NGÂN SÁCH: ${b.toLocaleString()}đ`);
  }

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
      const cost = it.includedInPackage
        ? "đã bao gồm"
        : it.estimatedCostVnd
        ? `${it.estimatedCostVnd.toLocaleString()}đ`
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
export async function applyItineraryEdit(
  tripId: string,
  action: EditAction,
  originalMessage: string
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
    case "ADJUST_PEOPLE": {
      const people = action.newPeople ?? peopleFrom(originalMessage);
      if (!people) return { ok: false, message: "Mình chưa đọc được số người mới. Ví dụ: \"đổi thành 3 người\".", applied: null };
      await prisma.itinerary.update({ where: { id: tripId }, data: { people } });
      return { ok: true, message: `Đã đổi số người tham gia thành ${people} người. Bạn có thể yêu cầu mình tính lại ngân sách theo số người mới.`, applied: { ...action, newPeople: people } };
    }

    case "ADJUST_DAYS": {
      const newDays = action.newDays;
      if (!newDays || newDays < 1) return { ok: false, message: "Mình chưa đọc được số ngày mới. Ví dụ: \"đổi thành 3 ngày 2 đêm\".", applied: null };
      if (newDays > 14) return { ok: false, message: "Hệ thống hỗ trợ tối đa 14 ngày cho mỗi chuyến đi.", applied: null };

      const currentDays = trip.itineraryDays.length;
      const maxExistingIdx = Math.max(...trip.itineraryDays.map((d) => d.dayIndex), 0);

      if (newDays > currentDays) {
        // THÊM NGÀY: Tạo ItineraryDay mới + điền hoạt động tham khảo từ DB
        const usedPlaceIds = new Set(allItems.map((i) => i.placeId).filter(Boolean));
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
            const place = await prisma.place.findFirst({
              where: {
                city: trip.city,
                category: slot.category,
                id: { notIn: [...usedPlaceIds] as string[] },
                ...(slot.category === "RESTAURANT" ? { avgPriceVnd: { lte: 200000 } } : { avgPriceVnd: { lte: 300000 } }),
              },
              orderBy: [{ rating: "desc" }, { avgPriceVnd: "asc" }],
            });
            if (place) {
              await prisma.itineraryItem.create({
                data: {
                  itineraryDayId: newDay.id,
                  placeId: place.id,
                  order: order++,
                  startTime: slot.startTime,
                  estimatedCostVnd: place.avgPriceVnd,
                },
              });
              usedPlaceIds.add(place.id);
              dayCost += place.avgPriceVnd || 0;
            }
          }

          // CHỈ thêm khách sạn nếu ĐÂY KHÔNG PHẢI LÀ NGÀY CUỐI CÙNG (Tour N ngày thì chỉ có N-1 đêm khách sạn)
          const isFinalDayOfTrip = i === newDays;
          if (!isFinalDayOfTrip) {
            const existingHotel = allItems.find((it) => (it.category || it.place?.category) === "HOTEL");
            if (existingHotel?.placeId) {
              await prisma.itineraryItem.create({
                data: {
                  itineraryDayId: newDay.id,
                  placeId: existingHotel.placeId,
                  order: order++,
                  startTime: "22:00",
                  estimatedCostVnd: 0, // Đã gồm trong phòng khách sạn chuyến đi
                  category: "HOTEL",
                  includedInPackage: true,
                },
              });
            }
          }

          await prisma.itineraryDay.update({ where: { id: newDay.id }, data: { estimatedCostVnd: dayCost } });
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
      const newTimeRange = action.newTimeRange || timeRangeFrom(originalMessage);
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
      return { ok: true, message: `Đã đổi giờ "${itemName(cand)}" thành ${newTimeRange} (Ngày ${cand.dayIndex}).`, applied: { ...action, newTimeRange } };
    }

    case "ADJUST_BUDGET": {
      const vnd = action.newBudgetVnd ?? parseVnd(originalMessage);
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
        const items = day.items;
        // Greedy nearest-neighbor từ điểm đầu tiên (giữ nguyên điểm xuất phát).
        const remaining = [...items];
        const ordered: TripItemRow[] = [];
        let cur = remaining.shift()!;
        ordered.push(cur);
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
          ordered.push(cur);
        }
        const beforeOrder = items.map((i) => i.id).join(",");
        const afterOrder = ordered.map((i) => i.id).join(",");
        if (beforeOrder !== afterOrder) {
          await prisma.$transaction(
            ordered.map((it, idx) =>
              prisma.itineraryItem.update({ where: { id: it.id }, data: { order: idx } })
            )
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
        action.targetCategory || categoryHint(originalMessage),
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
      const effectiveDay = action.dayIndex ?? (/cuoi|sau cung/.test(normalized(action.target || originalMessage)) ? maxDay : (/dau|dau tien/.test(normalized(action.target || originalMessage)) ? 1 : undefined));

      // Tự động nhận diện thay đại / bất kỳ và tự sửa lỗi inversion
      const msgNorm = normalized(originalMessage);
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
          const mThanh = originalMessage.match(/(?:thành|sang|bằng|by)\s+(.+)/i);
          if (mThanh || /chay|cafe|tra sua|lau|nuong|pho|bun|com/.test(normalized(action.target || ""))) {
            action.replacement = action.target;
            action.target = "bất kỳ";
            action.targetSelectionMode = "any_compatible";
          }
        }
      }

      const target = action.target || "";
      const effectiveHint = action.targetCategory || action.replacementCategory || (categoryHint(action.replacement || "") ?? categoryHint(originalMessage));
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
      if (action.replacement) {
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
      const hint = isHotel
        ? "HOTEL"
        : (action.replacementCategory || (categoryHint(action.replacement || "") ?? (categoryHint(originalMessage) ?? (isGenericRequest ? ownCategory : undefined))));
      const explicitHint = !isGenericRequest && hint ? hint : undefined;
      const targetCategory = action.replacementCategory || (isHotel ? "HOTEL" : (explicitHint ? (explicitHint as any) : (isCandRestaurant ? "RESTAURANT" : (action.targetCategory || (hint as any)))));
      const targetTags = action.replacementTags || [];
      const hintArray = Array.isArray(hint) ? hint : (hint ? [hint] : undefined);

      const isChay = !isHotel && (replNorm.includes("chay") || targetTags.some((t) => t.includes("chay")));
      let candidates = await prisma.place.findMany({
        where: {
          city: trip.city,
          id: { notIn: [...usedIds] as string[] },
          ...(isHotel
            ? { category: "HOTEL" }
            : targetCategory
            ? { category: Array.isArray(targetCategory) ? { in: targetCategory as any } : (targetCategory as any) }
            : isChay
            ? {
                category: "RESTAURANT",
                OR: [
                  { name: { contains: "Chay", mode: "insensitive" } },
                  { description: { contains: "chay", mode: "insensitive" } },
                  { tags: { hasSome: ["ẩm thực chay", "ăn chay", "cơm chay", "chay"] } },
                ],
              }
            : isGenericRequest && hintArray
            ? { category: { in: hintArray as any } }
            : {}),
        },
      });

      if (isChay && candidates.length === 0) {
        candidates = await prisma.place.findMany({
          where: {
            city: trip.city,
            id: { notIn: [...usedIds] as string[] },
            category: "RESTAURANT",
          },
        });
      }

      // 1. Loại bỏ các địa điểm trùng món ăn / thương hiệu với điểm đang bị thay thế (tránh đổi từ lẩu gà lá é sang lẩu gà lá é khác)
      let eligibleCandidates = candidates.filter((p) => !isSameDishOrBrand(candPlaceName, p.name));
      if (eligibleCandidates.length === 0) {
        eligibleCandidates = candidates;
      }

      // Nếu quán cũ là Cà phê và người dùng chỉ yêu cầu đổi generic ("cái khác", "rẻ hơn"),
      // thì ưu tiên cao nhất là tìm quán cà phê / trà khác, tránh nhảy sang lẩu/nướng
      if (isCandCafe && (isGenericRequest || /re hon|cai khac|quan khac/.test(replNorm))) {
        const cafeCandidates = eligibleCandidates.filter((p) => {
          const pn = normalized(p.name);
          return pn.includes("cafe") || pn.includes("ca phe") || p.tags?.some((t) => /cafe|ca phe|tra/.test(normalized(t)));
        });
        if (cafeCandidates.length > 0) {
          eligibleCandidates = cafeCandidates;
        }
      }

      // 2. Loại bỏ các địa điểm người dùng chê/ngán/không muốn ăn trong câu nói
      // VD: "gà lá é ngán lắm", "không phải gà lá é", "đừng ăn lẩu nữa"
      const origNorm = normalized(originalMessage);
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
      if (action.excludeKeywords && action.excludeKeywords.length > 0) {
        const excludes = action.excludeKeywords.map((k) => normalized(k)).filter(Boolean);
        if (excludes.length > 0) {
          const filtered = eligibleCandidates.filter((p) => {
            const pNorm = normalized(p.name);
            return !excludes.some((ex) => pNorm.includes(ex));
          });
          if (filtered.length > 0) eligibleCandidates = filtered;
        }
      }

      // "rẻ hơn" phải giữ đúng loại hoạt động và chỉ chọn phương án thực sự rẻ hơn.
      const wantsCheaper = /re hon|it ton|tiet kiem|gia thap|hoi dat|dat qua|mac qua/.test(origNorm) || action.replacementTags?.includes("cheaper");
      const originalCost = cand.estimatedCostVnd ?? cand.place?.avgPriceVnd ?? 0;
      if (wantsCheaper && originalCost <= 0) {
        return { ok: false, message: `Mình chưa có chi phí của "${candPlaceName}" nên không thể cam kết một lựa chọn rẻ hơn.`, applied: null };
      }
      if (wantsCheaper) {
        const cheaper = eligibleCandidates.filter((p) => (p.avgPriceVnd ?? Infinity) < originalCost);
        if (cheaper.length === 0) {
          return { ok: false, message: `Không có lựa chọn cùng loại rẻ hơn "${candPlaceName}" trong dữ liệu hiện có.`, applied: null };
        }
        eligibleCandidates = cheaper;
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
              if (p.tags?.some((t) => normalized(t).includes(tagNorm)) || ns.includes(tagNorm)) {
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
      if (isHotel && !action.dayIndex) {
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

      await prisma.itineraryItem.update({
        where: { id: cand.id },
        data: {
          placeId: best.id,
          title: null, // để Place.name làm tên hiển thị
          description: best.address,
          category: isHotel ? "HOTEL" : null,
          estimatedCostVnd: best.avgPriceVnd ?? cand.estimatedCostVnd,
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
      if (target) {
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

      const usedIds = new Set(allItems.map((i) => i.placeId).filter(Boolean));
      const targetNorm = normalized(target);
      const tokens = targetNorm.split(/\s+/).filter((t) => t.length >= 3);
      const targetCategory = action.replacementCategory || (categoryHint(action.target || "") as PlaceCategory | undefined) || (categoryHint(originalMessage) as PlaceCategory | undefined);
      const targetTags = action.replacementTags || [];
      let candidates = await prisma.place.findMany({
        where: {
          city: trip.city,
          id: { notIn: [...usedIds] as string[] },
          ...(targetCategory
            ? { category: Array.isArray(targetCategory) ? { in: targetCategory as any } : (targetCategory as any) }
            : {}),
        },
        include: { items: { select: { id: true } } },
      });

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
            if (p.tags?.some((t) => normalized(t).includes(tagNorm)) || ns.includes(tagNorm)) {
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
  originalMessage: string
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
    case "ADJUST_PEOPLE": {
      const people = action.newPeople ?? peopleFrom(originalMessage);
      if (!people) return { canApply: false, message: "Mình chưa đọc được số người mới. Ví dụ: \"đổi thành 3 người\".", summary: "Số người không hợp lệ", action };
      return {
        canApply: true,
        message: `Tôi dự kiến đổi số người tham gia từ **${trip.people}** thành **${people} người**. Bạn có xác nhận không?`,
        summary: `Đổi số người thành ${people}`,
        action: { ...action, newPeople: people },
      };
    }

    case "ADJUST_DAYS": {
      const newDays = action.newDays;
      const currentDays = trip.itineraryDays.length;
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
      const newTimeRange = action.newTimeRange || timeRangeFrom(originalMessage);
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
      const vnd = action.newBudgetVnd ?? parseVnd(originalMessage);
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
      const target = action.target || stripActionWords(originalMessage);
      const cand = pickBestItem(
        allItems,
        target,
        action.dayIndex,
        action.targetCategory || categoryHint(originalMessage),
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
        action: { ...action, targetItemId: cand.id, target: name, dayIndex: cand.dayIndex, targetCategory: (cand.category || cand.place?.category) as PlaceCategory | undefined },
      };
    }

    case "REPLACE": {
      const maxDay = Math.max(...trip.itineraryDays.map((d) => d.dayIndex), 1);
      const effectiveDay = action.dayIndex ?? (/cuoi|sau cung/.test(normalized(action.target || originalMessage)) ? maxDay : (/dau|dau tien/.test(normalized(action.target || originalMessage)) ? 1 : undefined));

      // Tự động nhận diện thay đại / bất kỳ và tự sửa lỗi inversion
      const msgNorm = normalized(originalMessage);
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
          const mThanh = originalMessage.match(/(?:thành|sang|bằng|by)\s+(.+)/i);
          if (mThanh || /chay|cafe|tra sua|lau|nuong|pho|bun|com/.test(normalized(action.target || ""))) {
            action.replacement = action.target;
            action.target = "bất kỳ";
            action.targetSelectionMode = "any_compatible";
          }
        }
      }

      const target = action.target || "";
      const effectiveHint = action.targetCategory || action.replacementCategory || (categoryHint(action.replacement || "") ?? categoryHint(originalMessage));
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

      // Kiểm tra xem địa điểm thay thế người dùng yêu cầu có trùng với các địa điểm đang có trong lịch trình không (loại trừ nơi lưu trú)
      if (action.replacement) {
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
        : (action.replacementCategory || (categoryHint(action.replacement || "") ?? (categoryHint(originalMessage) ?? (isGenericRequest ? ownCategory : undefined))));
      const explicitHint = !isGenericRequest && hint ? hint : undefined;
      const targetCategory = action.replacementCategory || (isHotel ? "HOTEL" : (explicitHint ? (explicitHint as any) : (isCandRestaurant ? "RESTAURANT" : (action.targetCategory || (hint as any)))));
      const targetTags = action.replacementTags || [];
      const hintArray = Array.isArray(hint) ? hint : (hint ? [hint] : undefined);

      const isChay = !isHotel && (replNorm.includes("chay") || targetTags.some((t) => t.includes("chay")));
      let candidates = await prisma.place.findMany({
        where: {
          city: trip.city,
          id: { notIn: [...usedIds] as string[] },
          ...(isHotel
            ? { category: "HOTEL" }
            : targetCategory
            ? { category: Array.isArray(targetCategory) ? { in: targetCategory as any } : (targetCategory as any) }
            : isChay
            ? {
                category: "RESTAURANT",
                OR: [
                  { name: { contains: "Chay", mode: "insensitive" } },
                  { description: { contains: "chay", mode: "insensitive" } },
                  { tags: { hasSome: ["ẩm thực chay", "ăn chay", "cơm chay", "chay"] } },
                ],
              }
            : isGenericRequest && hintArray
            ? { category: { in: hintArray as any } }
            : {}),
        },
      });

      if (isChay && candidates.length === 0) {
        candidates = await prisma.place.findMany({
          where: {
            city: trip.city,
            id: { notIn: [...usedIds] as string[] },
            category: "RESTAURANT",
          },
        });
      }

      // 1. Loại bỏ các địa điểm trùng món ăn / thương hiệu với điểm đang bị thay thế (tránh đổi từ lẩu gà lá é sang lẩu gà lá é khác)
      let eligibleCandidates = candidates.filter((p) => !isSameDishOrBrand(candPlaceName, p.name));
      if (eligibleCandidates.length === 0) {
        eligibleCandidates = candidates;
      }

      // Nếu quán cũ là Cà phê và người dùng chỉ yêu cầu đổi generic ("cái khác", "rẻ hơn"),
      // thì ưu tiên cao nhất là tìm quán cà phê / trà khác, tránh nhảy sang lẩu/nướng
      if (isCandCafe && (isGenericRequest || /re hon|cai khac|quan khac/.test(replNorm))) {
        const cafeCandidates = eligibleCandidates.filter((p) => {
          const pn = normalized(p.name);
          return pn.includes("cafe") || pn.includes("ca phe") || p.tags?.some((t) => /cafe|ca phe|tra/.test(normalized(t)));
        });
        if (cafeCandidates.length > 0) {
          eligibleCandidates = cafeCandidates;
        }
      }

      // 2. Loại bỏ các địa điểm người dùng chê/ngán/không muốn ăn trong câu nói
      // VD: "gà lá é ngán lắm", "không phải gà lá é", "đừng ăn lẩu nữa"
      const origNorm = normalized(originalMessage);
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
      if (action.excludeKeywords && action.excludeKeywords.length > 0) {
        const excludes = action.excludeKeywords.map((k) => normalized(k)).filter(Boolean);
        if (excludes.length > 0) {
          const filtered = eligibleCandidates.filter((p) => {
            const pNorm = normalized(p.name);
            return !excludes.some((ex) => pNorm.includes(ex));
          });
          if (filtered.length > 0) eligibleCandidates = filtered;
        }
      }

      const wantsCheaper = /re hon|it ton|tiet kiem|gia thap|hoi dat|dat qua|mac qua/.test(origNorm) || action.replacementTags?.includes("cheaper");
      const originalCost = cand.estimatedCostVnd ?? cand.place?.avgPriceVnd ?? 0;
      if (wantsCheaper && originalCost <= 0) {
        return {
          canApply: false,
          message: `Mình chưa có chi phí của "${candPlaceName}" nên không thể cam kết một lựa chọn rẻ hơn.`,
          summary: "Thiếu dữ liệu chi phí",
          action,
        };
      }
      if (wantsCheaper) {
        const cheaper = eligibleCandidates.filter((p) => (p.avgPriceVnd ?? Infinity) < originalCost);
        if (cheaper.length === 0) {
          return {
            canApply: false,
            message: `Không có lựa chọn cùng loại rẻ hơn "${candPlaceName}" trong dữ liệu hiện có.`,
            summary: "Không có lựa chọn rẻ hơn",
            action,
          };
        }
        eligibleCandidates = cheaper;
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
              if (p.tags?.some((t) => normalized(t).includes(tagNorm)) || ns.includes(tagNorm)) {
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
      const oldName = itemName(cand);
      const isWholeTripHotel = isHotel && !action.dayIndex;
      const priceStr = best.avgPriceVnd ? ` (~${best.avgPriceVnd.toLocaleString()}đ${isHotel ? "/đêm" : ""})` : "";
      const reasonSuffix = action.reason ? `\n\n> 💡 *Lý do gợi ý:* ${action.reason}` : "";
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
        action: { ...action, replacementPlaceId: best.id },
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

      // Kiểm tra trùng lặp với các địa điểm đang có trong lịch trình (loại trừ nơi lưu trú)
      if (target) {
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
            canApply: false,
            message: `⚠️ Cảnh báo trùng lặp: Địa điểm "${itemName(existingDup)}" đã có trong lịch trình tại Ngày ${existingDup.dayIndex}. Bạn hãy chọn điểm đến khác nhé.`,
            summary: "Địa điểm đã có trong lịch trình",
            action,
          };
        }
      }
      const usedIds = new Set(allItems.map((i) => i.placeId).filter(Boolean));
      const targetNorm = normalized(target);
      const tokens = targetNorm.split(/\s+/).filter((t) => t.length >= 3);
      const targetCategory = action.replacementCategory || (categoryHint(action.target || "") as PlaceCategory | undefined) || (categoryHint(originalMessage) as PlaceCategory | undefined);
      const targetTags = action.replacementTags || [];
      let candidates = await prisma.place.findMany({
        where: {
          city: trip.city,
          id: { notIn: [...usedIds] as string[] },
          ...(targetCategory
            ? { category: Array.isArray(targetCategory) ? { in: targetCategory as any } : (targetCategory as any) }
            : {}),
        },
        include: { items: { select: { id: true } } },
      });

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
            if (p.tags?.some((t) => normalized(t).includes(tagNorm)) || ns.includes(tagNorm)) {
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
        action: { ...action, replacementPlaceId: best.id },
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
  // 0. Nếu Agent chỉ định chính xác ID của item qua snapshot ([ID: ...]), trả về ngay
  if (targetItemId) {
    const exact = items.find((i) => i.id === targetItemId);
    if (exact) return exact;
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
    const nonHotel = pool.filter((i) => (i.category || i.place?.category) !== "HOTEL");
    const candidateList = nonHotel.length ? nonHotel : pool;

    const replText = replacement ? normalized(replacement) : "";
    const isFood =
      hintCategory === "RESTAURANT" ||
      (Array.isArray(hintCategory) && hintCategory.includes("RESTAURANT")) ||
      /chay|an|com|quan|bun|pho|lau|nuong|banh|cafe|ca phe|uong/.test(replText);

    if (isFood) {
      // Ưu tiên chọn 1 quán ăn/nhà hàng hiện tại trong lịch trình để thay thế
      const dining = candidateList.find((i) => (i.category || i.place?.category) === "RESTAURANT");
      if (dining) return dining;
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

    // Nếu không có slot cùng loại, lấy slot đầu tiên không phải hotel
    return candidateList[0] || null;
  }

  // 1. "đắt nhất / chi phí cao nhất" → max cost
  if (/cao nhat|dat nhat|mac nhat/.test(targetNorm)) {
    const sorted = [...pool].sort(
      (a, b) => (b.estimatedCostVnd || 0) - (a.estimatedCostVnd || 0)
    );
    return sorted[0] && (sorted[0].estimatedCostVnd || 0) > 0 ? sorted[0] : null;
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
