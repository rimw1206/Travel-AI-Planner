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
  | "REOPTIMIZE_ROUTE"
  | "ADJUST_BUDGET"
  | "NONE";

export interface EditAction {
  action: EditActionType;
  /** Từ/cụm chỉ hoạt động cần sửa (VD: "quán ăn trưa", "cafe", "bất kỳ"). */
  target?: string;
  /** Cho REPLACE: hoạt động thay thế. */
  replacement?: string;
  /** 1-based; bỏ trống = áp toàn bộ / ngày đầu tùy hành động. */
  dayIndex?: number;
  /** Cho ADJUST_BUDGET (VND). */
  newBudgetVnd?: number;
  /** Chế độ chọn mục tiêu: "specific" (cụ thể) | "any_compatible" (tự chọn linh hoạt) | "user_select" */
  targetSelectionMode?: "specific" | "any_compatible" | "user_select";
}

/** Chuẩn hóa tiếng Việt để so khớp không phân biệt dấu/case. */
export function normalized(text: string): string {
  return (text ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/đ/g, "d")
    .trim();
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

/** Số ngày/ngày trong lời nhắn: "ngày 2" → 2. */
function dayIndexFrom(message: string): number | undefined {
  const m = normalized(message).match(/ngay\s*(\d{1,2})/);
  if (!m) return undefined;
  const n = parseInt(m[1], 10);
  return n >= 1 ? n : undefined;
}

/** Rule-based fallback — chạy được khi LLM offline (Colab tắt, không có Gemini). */
export function classifyByRules(message: string): EditAction {
  const norm = normalized(message);
  const dayIndex = dayIndexFrom(message);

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
  return { action: "NONE" };
}

/** LLM phân loại (khi có); lỗi/offline → rule-based. */
export async function classifyEditIntent(message: string, history: Array<{ role: string; content: string }> = []): Promise<EditAction> {
  try {
    const recent = history.slice(-4).map((h) => `${h.role}: ${h.content}`).join("\n");
    const prompt = `Phân loại ý định chỉnh sửa lịch trình du lịch. CHỈ trả JSON.
Các action hợp lệ: ADD, REMOVE, REPLACE, REOPTIMIZE_ROUTE, ADJUST_BUDGET, NONE.
- ADD/REMOVE: target = tên hoạt động/địa điểm được nói tới (ngắn gọn, không dấu cũng được).
- REPLACE:
  target = thứ bị thay trong lịch trình hiện tại. Nếu người dùng nói "thay đại", "bất kỳ", "cái nào cũng được" thì đặt target = "bất kỳ" và targetSelectionMode = "any_compatible".
  TUYỆT ĐỐI KHÔNG tự sinh hoặc gán tên quán/món ăn mới vào trường target.
  TUYỆT ĐỐI KHÔNG chọn khách sạn / nơi lưu trú trừ khi người dùng nói rõ muốn đổi khách sạn.
  CHÚ Ý CÂU PHỦ ĐỊNH / ĐÍNH CHÍNH: Nếu câu có "không phải X", "chứ không phải X", "đừng đổi X" thì X TUYỆT ĐỐI KHÔNG PHẢI là target!
  replacement = thứ thay thế (món ăn, quán, trải nghiệm người dùng muốn thêm vào).
  targetSelectionMode = "specific" (nếu có điểm cụ thể) hoặc "any_compatible" (nếu nói thay đại/bất kỳ/tuỳ ý).
- REOPTIMIZE_ROUTE: sắp xếp lại lộ trình / giảm quãng đường.
- ADJUST_BUDGET: đổi ngân sách → newBudgetVnd (VND, ví dụ "2 triệu" = 2000000).
- NONE: không phải yêu cầu chỉnh sửa lịch trình (chỉ hỏi/tư vấn).
dayIndex (1-based) nếu user chỉ định "ngày N"; nếu không → bỏ trống.

Lịch sử hội thoại (nếu có):
${recent || "(không)"}

Câu: "${message}"
JSON:`;
    const raw = await callLLMForJSON<any>(prompt);
    const allowed: EditActionType[] = ["ADD", "REMOVE", "REPLACE", "REOPTIMIZE_ROUTE", "ADJUST_BUDGET", "NONE"];
    if (raw && allowed.includes(raw.action)) {
      const isWildcard =
        raw.targetSelectionMode === "any_compatible" ||
        /dai|bat ky|bat cu|cai nao|cho nao|nao do|cung duoc|tuy y/.test(normalized(raw.target || message));
      return {
        action: raw.action,
        target: isWildcard ? "bất kỳ" : (typeof raw.target === "string" ? raw.target : undefined),
        replacement: typeof raw.replacement === "string" ? raw.replacement : undefined,
        dayIndex: typeof raw.dayIndex === "number" ? raw.dayIndex : dayIndexFrom(message),
        newBudgetVnd: typeof raw.newBudgetVnd === "number" ? raw.newBudgetVnd : parseVnd(message) ?? undefined,
        targetSelectionMode: isWildcard ? "any_compatible" : (raw.targetSelectionMode || "specific"),
      };
    }
  } catch {
    /* LLM offline → rule-based */
  }
  return classifyByRules(message);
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

const tripInclude = {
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

function itemName(item: TripItemRow): string {
  return item.title || item.place?.name || "";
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
      const cand = pickBestItem(allItems, target, action.dayIndex, categoryHint(originalMessage));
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
      const effectiveHint = categoryHint(action.replacement || "") ?? categoryHint(originalMessage);
      const cand = pickBestItem(allItems, target, effectiveDay, effectiveHint, action.targetSelectionMode, action.replacement);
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

      // Ưu tiên category hint từ chính action.replacement trước
      const ownCategory = cand.category || cand.place?.category || null;
      const isHotel = ownCategory === "HOTEL" || /khach san|hotel|homestay|resort|nha nghi/.test(replNorm) || /khach san|hotel|homestay|resort|nha nghi/.test(normalized(target));
      const hint = isHotel ? "HOTEL" : (categoryHint(action.replacement || "") ?? (isGenericRequest ? (categoryHint(originalMessage) ?? ownCategory) : undefined));
      const hintArray = Array.isArray(hint) ? hint : (hint ? [hint] : undefined);

      const isChay = !isHotel && replNorm.includes("chay");
      let candidates = await prisma.place.findMany({
        where: {
          city: trip.city,
          id: { notIn: [...usedIds] as string[] },
          ...(isHotel
            ? { category: "HOTEL" }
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

      let best: (typeof candidates)[number] | null = null;
      if (isGenericRequest) {
        best = [...candidates].sort(
          (a, b) => (b.rating ?? 0) - (a.rating ?? 0) || (b.avgPriceVnd ?? 0) - (a.avgPriceVnd ?? 0)
        )[0] ?? null;
      } else {
        let bestScore = -1;
        for (const p of candidates) {
          const ns = normalized(p.name);
          let score = 0;
          if (isChay && (ns.includes("chay") || p.description?.toLowerCase().includes("chay"))) {
            score += 5.0;
          }
          if (replNorm.includes("cho dem") && ns.includes("cho dem")) score += 4.0;
          if (ns.includes(replNorm) || replNorm.includes(ns)) score += 3.0;
          for (const t of specificTokens) {
            if (ns.includes(t)) score += 1.5;
          }
          if (hintArray && hintArray.includes(p.category)) score += 0.5;
          if (p.rating) score += Math.min(p.rating / 10, 0.3);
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
      // Hint category từ CÂU GỐC (target sau stripActionWords đã mất dấu vết "tham quan")
      const hint = categoryHint(originalMessage);
      const candidates = await prisma.place.findMany({
        where: {
          city: trip.city,
          id: { notIn: [...usedIds] as string[] },
          ...(hint ? { category: hint as any } : {}),
        },
        include: { items: { select: { id: true } } },
      });
      let best: (typeof candidates)[number] | null = null;
      let bestScore = 0;
      for (const p of candidates) {
        const ns = normalized(p.name);
        let score = 0;
        for (const t of tokens) if (ns.includes(t)) score += 0.4;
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
      if (!best) {
        // Fallback: place CHƯA DÙNG tốt nhất theo rating (không lấy đại [0])
        best =
          [...candidates].sort(
            (a, b) => (b.rating ?? 0) - (a.rating ?? 0) || (b.avgPriceVnd ?? 0) - (a.avgPriceVnd ?? 0)
          )[0] ?? null;
      }
      if (!best) {
        return {
          ok: false,
          message: `Không tìm thấy địa điểm phù hợp "${target}" trong dữ liệu ${trip.city}.`,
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
      const cand = pickBestItem(allItems, target, action.dayIndex, categoryHint(originalMessage));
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
        action,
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
      const effectiveHint = categoryHint(action.replacement || "") ?? categoryHint(originalMessage);
      const cand = pickBestItem(allItems, target, effectiveDay, effectiveHint, action.targetSelectionMode, action.replacement);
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

      // Ưu tiên category hint từ chính action.replacement trước
      const ownCategory = cand.category || cand.place?.category || null;
      const isHotel = ownCategory === "HOTEL" || /khach san|hotel|homestay|resort|nha nghi/.test(replNorm) || /khach san|hotel|homestay|resort|nha nghi/.test(normalized(target));
      const hint = isHotel ? "HOTEL" : (categoryHint(action.replacement || "") ?? (isGenericRequest ? (categoryHint(originalMessage) ?? ownCategory) : undefined));
      const hintArray = Array.isArray(hint) ? hint : (hint ? [hint] : undefined);

      const isChay = !isHotel && replNorm.includes("chay");
      let candidates = await prisma.place.findMany({
        where: {
          city: trip.city,
          id: { notIn: [...usedIds] as string[] },
          ...(isHotel
            ? { category: "HOTEL" }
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

      let best: (typeof candidates)[number] | null = null;
      if (isGenericRequest) {
        best = [...candidates].sort(
          (a, b) => (b.rating ?? 0) - (a.rating ?? 0) || (b.avgPriceVnd ?? 0) - (a.avgPriceVnd ?? 0)
        )[0] ?? null;
      } else {
        let bestScore = -1;
        for (const p of candidates) {
          const ns = normalized(p.name);
          let score = 0;
          if (isChay && (ns.includes("chay") || p.description?.toLowerCase().includes("chay"))) {
            score += 5.0;
          }
          if (replNorm.includes("cho dem") && ns.includes("cho dem")) score += 4.0;
          if (ns.includes(replNorm) || replNorm.includes(ns)) score += 3.0;
          for (const t of specificTokens) {
            if (ns.includes(t)) score += 1.5;
          }
          if (hintArray && hintArray.includes(p.category)) score += 0.5;
          if (p.rating) score += Math.min(p.rating / 10, 0.3);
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
      const message = isWholeTripHotel
        ? `Tôi đề xuất đổi nơi lưu trú từ **"${oldName}"** sang **"${best.name}"**${priceStr} cho toàn bộ chuyến đi. Bạn có xác nhận đổi không?`
        : `Tôi đề xuất thay thế **"${oldName}"** bằng **"${best.name}"**${priceStr} vào Ngày ${cand.dayIndex}. Bạn có xác nhận đổi không?`;
      const summary = isWholeTripHotel
        ? `Đổi khách sạn ➔ "${best.name}" (Toàn bộ chuyến đi)`
        : `Thay "${oldName}" ➔ "${best.name}" (Ngày ${cand.dayIndex})`;
      return {
        canApply: true,
        message,
        summary,
        action,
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
      const hint = categoryHint(originalMessage);
      const candidates = await prisma.place.findMany({
        where: {
          city: trip.city,
          id: { notIn: [...usedIds] as string[] },
          ...(hint ? { category: hint as any } : {}),
        },
        include: { items: { select: { id: true } } },
      });
      let best: (typeof candidates)[number] | null = null;
      let bestScore = 0;
      for (const p of candidates) {
        const ns = normalized(p.name);
        let score = 0;
        for (const t of tokens) if (ns.includes(t)) score += 0.4;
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
      if (!best) {
        return {
          canApply: false,
          message: `Không tìm thấy địa điểm phù hợp "${target}" trong dữ liệu ${trip.city}.`,
          summary: "Không tìm thấy địa điểm",
          action,
        };
      }
      const priceStr = best.avgPriceVnd ? ` (chi phí ước tính: ${best.avgPriceVnd.toLocaleString()}đ)` : "";
      return {
        canApply: true,
        message: `Tôi tìm thấy **"${best.name}"**${priceStr} rất phù hợp. Bạn có xác nhận thêm vào Ngày ${dayIndex} không?`,
        summary: `Thêm "${best.name}" vào Ngày ${dayIndex}`,
        action,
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
  replacement?: string
) {
  const scoped = dayIndex ? items.filter((i) => i.dayIndex === dayIndex) : items;
  const rawPool = scoped.length ? scoped : items;
  const targetNorm = normalized(target);

  // TUYỆT ĐỐI KHÔNG CHỌN KHÁCH SẠN / LƯU TRÚ trừ khi user nói rõ "khách sạn" / "hotel" / "lưu trú"
  const isExplicitHotelTarget = /khach san|hotel|luu tru|homestay|resort|nha nghi/.test(targetNorm);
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
  if (hintCategory || /sang|trua|chieu|toi/.test(targetNorm)) {
    const effectiveCat = hintCategory || (/an|quan|mon/.test(targetNorm) ? "RESTAURANT" : undefined);
    const byCat = effectiveCat
      ? pool.filter((i) => {
          const cat = i.category || i.place?.category;
          return Array.isArray(effectiveCat) ? effectiveCat.includes(cat as any) : cat === effectiveCat;
        })
      : pool;

    if (byCat.length) {
      // 1. Bữa sáng (06:00 - 10:00)
      if (/sang|breakfast/.test(targetNorm)) {
        const inSlot = byCat.filter((i) => {
          const h = parseInt((i.startTime || "").slice(0, 2), 10);
          return Number.isFinite(h) && h >= 6 && h <= 10;
        });
        if (inSlot[0]) return inSlot[0];
      }
      // 2. Bữa trưa (11:00 - 14:00)
      if (/trua|lunch/.test(targetNorm)) {
        const inSlot = byCat.filter((i) => {
          const h = parseInt((i.startTime || "").slice(0, 2), 10);
          return Number.isFinite(h) && h >= 11 && h <= 14;
        });
        if (inSlot[0]) return inSlot[0];
      }
      // 3. Buổi chiều / ăn xế (14:00 - 17:00)
      if (/chieu|snack|xe/.test(targetNorm)) {
        const inSlot = byCat.filter((i) => {
          const h = parseInt((i.startTime || "").slice(0, 2), 10);
          return Number.isFinite(h) && h >= 14 && h <= 17;
        });
        if (inSlot[0]) return inSlot[0];
      }
      // 4. Bữa tối / hoạt động tối (17:00 - 22:00)
      if (/toi|dinner|night/.test(targetNorm)) {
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
