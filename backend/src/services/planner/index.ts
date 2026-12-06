/**
 * Pipeline Orchestrator v10 — Multi-Agent Travel Planner
 *
 * Kiến trúc:
 *   LLM #1 (Intent) → DB Retrieval → LLM #2 (Planner) → LLM #3 (Critic) → Backend Repair
 *
 * File này chỉ điều phối flow, không chứa business logic.
 */

import { prisma } from "../../db/prismaClient";
import { callLLM } from "../llmService";
import { retrievePlaces, parseSearchCriteria, PlaceSearchCriteria } from "../itineraryEditor";

// Re-export types
export type {
  TripRequest,
  ExtractedIntent,
  StructuredMeals,
  CriticIssue,
  CriticResponse,
  PlannerResult,
  PipelineStats,
} from "./types";

import { TripRequest, ExtractedIntent, PlannerResult, CriticIssue, textOf } from "./types";
import { generateTripPlanWithProgress } from "./generateWithProgress";
import { cityFromMessage } from "./intentAgent";
import {
  getOrCreateSession,
  updateSession,
  appendHistory,
} from "../../session/contextManager";

/** Raised before any planning LLM call when the requested city has no records. */
export class CityDataUnavailableError extends Error {
  constructor(public readonly city: string) {
    super(`Chưa có dữ liệu địa điểm cho ${city}. Vui lòng chọn điểm đến khác hoặc nạp dữ liệu cho thành phố này.`);
    this.name = "CityDataUnavailableError";
  }
}

// ============================================================
// Main Pipeline (Gọi qua generateTripPlanWithProgress để duy nhất 1 nguồn logic)
// ============================================================

export async function generateTripPlan(req: TripRequest): Promise<PlannerResult> {
  return generateTripPlanWithProgress(req);
}

/**
 * Chat có context DB:
 * - Nếu truyền itineraryId → ngữ cảnh = lịch trình đó (đúng thành phố, đúng hoạt động),
 *   KHÔNG còn hardcode "Đà Lạt".
 * -history từ client (nếu có) được đưa vào prompt; fallback lấy từ contextManager.
 * - LLM không phản hồi → trả thông báo thân thiện thay vì throw 500.
 */
export async function chatWithContext(
  message: string,
  history: Array<{ role: string; content: string }> = [],
  opts: { itineraryId?: string; searchCriteria?: PlaceSearchCriteria } = {}
): Promise<string> {
  const sessionId = opts.itineraryId ?? "public";
  const session = getOrCreateSession(sessionId);
  if (opts.itineraryId) updateSession(sessionId, { currentItineraryId: opts.itineraryId });

  // Ưu tiên history client gửi; không có thì dùnghistory đã lưu session (6 lượt cuối)
  const transcript = (history.length ? history : session.history)
    .slice(-6)
    .map((h) => `${h.role === "assistant" ? "Trợ lý" : "Khách"}: ${h.content}`)
    .join("\n");

  // Ngữ cảnh lịch trình đang mở
  let tripCtx = "";
  let city: string | null = null;
  let currentHotelReply: string | null = null;
  if (opts.itineraryId) {
    const trip = await prisma.itinerary.findUnique({
      where: { id: opts.itineraryId },
      include: {
        itineraryDays: {
          orderBy: { dayIndex: "asc" },
          include: { items: { orderBy: { order: "asc" }, include: { place: true } } },
        },
      },
    });
    if (trip) {
      city = trip.city;

      // Tìm hoạt động có chi phí cao nhất và thấp nhất trong lịch trình
      let maxCostItem: { name: string; cost: number; dayIndex: number } | null = null;
      for (const d of trip.itineraryDays) {
        for (const it of d.items) {
          const name = it.title || it.place?.name || "Hoạt động";
          const cost = it.includedInPackage ? 0 : (it.estimatedCostVnd || it.place?.avgPriceVnd || 0);
          if (cost > 0) {
            if (!maxCostItem || cost > maxCostItem.cost) {
              maxCostItem = { name, cost, dayIndex: d.dayIndex };
            }
          }
        }
      }

      const dayLines = trip.itineraryDays.map((d) => {
        const itemsText = d.items
          .map((it, idx) => {
            const name = it.place?.name || it.title || "?";
            const itCost = it.includedInPackage ? 0 : (it.estimatedCostVnd && it.estimatedCostVnd > 0 ? it.estimatedCostVnd : (it.place?.avgPriceVnd || it.place?.entryFee || 0));
            const cost = it.includedInPackage ? "đã tính ở lưu trú" : (itCost > 0 ? `~${itCost.toLocaleString()}đ` : "miễn phí");
            const source = it.placeId ? "dữ liệu địa điểm" : "mục tự thêm";
            const cat = it.category || it.place?.category || "ACTIVITY";
            const time = it.startTime || "--:--";
            return `    ${idx + 1}. [${time}] [${cat}] ${name} (${cost}; ${source})`;
          })
          .join("\n");
        return `  [NGÀY ${d.dayIndex}]:\n${itemsText || "    (Chưa có hoạt động)"}`;
      });

      const cap = trip.budgetCapVnd || trip.totalBudgetVnd;
      const capStr = cap ? `${cap.toLocaleString()}đ` : "chưa đặt";
      const maxStr = maxCostItem ? `\n- Hoạt động đắt nhất trong lịch trình hiện tại: "${maxCostItem.name}" (~${maxCostItem.cost.toLocaleString()}đ tại Ngày ${maxCostItem.dayIndex})` : "";

      // Tự động tra cứu trực tiếp nếu khách hỏi "hoạt động đầu/cuối ngày X" (hỗ trợ cả "ngày đầu", "ngày cuối", gõ dính "dongcuoi")
      const msgNormDay = (message || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/đ/g, "d")
        .replace(/\bnaht\b/g, "nhat");
      const mDayPos = msgNormDay.match(/(?:hoat\s*dong|diem|cho|quan|cai)\s*(cuoi|sau\s*cung|dau|dau\s*tien)(?:\s*cua)?\s*ngay\s*(\d+|dau|dau\s*tien|cuoi|cuoi\s*cung)/);
      let directPosHint = "";
      if (mDayPos) {
        const posType = mDayPos[1];
        const rawDayToken = mDayPos[2];
        const maxDayNum = Math.max(...trip.itineraryDays.map((d) => d.dayIndex), 1);
        const targetDayNum = /dau/.test(rawDayToken)
          ? 1
          : /cuoi/.test(rawDayToken)
          ? maxDayNum
          : parseInt(rawDayToken, 10);
        const dayObj = trip.itineraryDays.find((d) => d.dayIndex === targetDayNum);
        if (dayObj && dayObj.items.length > 0) {
          const nonHotels = dayObj.items.filter((it) => (it.category || it.place?.category) !== "HOTEL");
          const list = nonHotels.length ? nonHotels : dayObj.items;
          const picked = /cuoi|sau cung/.test(posType) ? list[list.length - 1] : list[0];
          const pName = picked.place?.name || picked.title || "Hoạt động";
          const pCost = picked.includedInPackage ? 0 : (picked.estimatedCostVnd || picked.place?.avgPriceVnd || picked.place?.entryFee || 0);
          const pSource = picked.placeId ? "dữ liệu địa điểm" : "MỤC TỰ THÊM, CHƯA XÁC MINH";
          const hotelLast = dayObj.items.find((it) => (it.category || it.place?.category) === "HOTEL");
          const hotelNote = /cuoi|sau cung/.test(posType) && hotelLast
            ? ` (sau đó về nghỉ đêm tại "${hotelLast.place?.name || hotelLast.title}")`
            : "";
          directPosHint = `\n★ TRA CỨU TRỰC TIẾP NGÀY ${targetDayNum}: Hoạt động ${/cuoi|sau cung/.test(posType) ? "cuối" : "đầu"} của Ngày ${targetDayNum} là "${pName}" (${picked.startTime || "--:--"}, ~${pCost.toLocaleString()}đ; ${pSource})${hotelNote}. BẮT BUỘC dùng chính xác thông tin này để trả lời, KHÔNG nhầm sang ngày khác.`;
        }
      }

      tripCtx = `Lịch trình đang mở "${trip.title}" (${trip.city}, ${trip.days} ngày, ${trip.people} người):
- Hạn mức ngân sách: ${capStr}${maxStr}${directPosHint}
- Chi tiết các ngày:
${dayLines.join("\n")}`;

      // ── Tự động nhận diện địa điểm / hoạt động du khách đang hỏi tới ──
      const msgNorm = (message || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");
      const hasPronoun = /hoat dong do|quan do|cho do|diem do|\bno\b|dia diem do|o do|cai do/.test(msgNorm);
      const isAboutActivity = /la gi|la sao|the nao|co gi|ra sao|choi gi|an gi|o dau|gio mo cua|thong tin|gioi thieu|trai nghiem/.test(msgNorm);

      let focusedPlace: any = null;
      const allTripItems = trip.itineraryDays.flatMap((d: any) => d.items.map((it: any) => ({ ...it, dayIndex: d.dayIndex })));

      // Trả lời trực tiếp nếu khách hỏi đang ở khách sạn nào / giá bao nhiêu trong lịch trình
      const isAskingCurrentHotel =
        /(?:dang o|hien tai.*o|trong lich trinh.*o|o khach san nao|khach san nao|khach san gi|luu tru nao|luu tru gi)/.test(msgNorm) &&
        !/re nhat|dat nhat|mac nhat|cao nhat|tot nhat|goi y|tim|xem/.test(msgNorm);
      if (isAskingCurrentHotel) {
        const hotelItems = allTripItems.filter((it: any) => (it.category || it.place?.category) === "HOTEL");
        if (hotelItems.length > 0) {
          const uniqueMap = new Map<string, { name: string; price: number; days: number[]; address?: string | null }>();
          for (const h of hotelItems) {
            const name = h.place?.name || h.title || "Khách sạn";
            const price = (h.place?.avgPriceVnd && h.place.avgPriceVnd > 0)
              ? h.place.avgPriceVnd
              : (h.estimatedCostVnd && h.estimatedCostVnd > 0 ? h.estimatedCostVnd : 0);
            const existing = uniqueMap.get(name);
            if (existing) {
              existing.days.push(h.dayIndex);
            } else {
              uniqueMap.set(name, { name, price, days: [h.dayIndex], address: h.place?.address });
            }
          }
          const lines = Array.from(uniqueMap.values()).map((h) => {
            const priceTxt = h.price > 0 ? `~${h.price.toLocaleString("vi-VN")}đ/đêm` : "chưa có dữ liệu giá";
            const addrTxt = h.address ? ` (${h.address})` : "";
            return `- **${h.name}** — ${priceTxt}${addrTxt} (Đêm Ngày ${h.days.join(", ")})`;
          });
          currentHotelReply = `Hiện tại trong lịch trình, bạn đang lưu trú tại:\n${lines.join("\n")}\n\nNếu muốn đổi sang khách sạn khác rẻ hơn hoặc gần trung tâm hơn, bạn cứ nhắn mình nhé!`;
        }
      }

      if (hasPronoun) {
        // Ưu tiên tìm địa điểm được nhắc đến trong tin nhắn trợ lý liền trước
        const lastAssistantMsg = [...(history || [])].reverse().find((h) => h.role === "assistant")?.content || "";
        for (const it of allTripItems) {
          const pName = it.place?.name || it.title;
          if (pName && pName.length >= 3 && lastAssistantMsg.toLowerCase().includes(pName.toLowerCase())) {
            focusedPlace = it.place || it;
            break;
          }
        }
      }

      if (!focusedPlace) {
        // Tìm theo từ khóa trong câu hỏi của du khách (VD: "truot mang la sao" -> khớp "Trượt Máng Alpine Coaster Thác Datanla")
        for (const it of allTripItems) {
          const pName = (it.place?.name || it.title || "").toLowerCase();
          const pNorm = pName.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");
          const words = msgNorm.split(/\s+/).filter((w) => w.length >= 3 && !/^(la|sao|the|nao|gi|co|khong|di|o|tai|cho|quan|diem|hoat|dong|ban|toi|minh|v|va)$/.test(w));
          if (words.length > 0 && words.some((w) => pNorm.includes(w))) {
            focusedPlace = it.place || it;
            break;
          }
        }
      }

      if (!focusedPlace && isAboutActivity && city) {
        const words = msgNorm.split(/\s+/).filter((w) => w.length >= 3 && !/^(la|sao|the|nao|gi|co|khong|di|o|tai|cho|quan|diem|hoat|dong|ban|toi|minh|v|va)$/.test(w));
        if (words.length > 0) {
          for (const w of words) {
            const dbP = await prisma.place.findFirst({
              where: {
                city,
                name: { contains: w, mode: "insensitive" },
              },
            });
            if (dbP) {
              focusedPlace = dbP;
              break;
            }
          }
        }
      }

      if (focusedPlace) {
        const p = focusedPlace.place || focusedPlace;
        const pName = p.name || focusedPlace.title;
        const isCustomUnverified = !focusedPlace.placeId && !focusedPlace.place;
        const pDesc = p.description || focusedPlace.description || "chưa có thông tin đã xác minh";
        const pAddr = p.address ? `- Địa chỉ: ${p.address}` : "";
        const pPrice = p.avgPriceVnd ? `- Giá tham khảo: ~${p.avgPriceVnd.toLocaleString()}đ` : (p.entryFee ? `- Giá vé: ~${p.entryFee.toLocaleString()}đ` : "");
        const pTags = p.tags?.length ? `- Đặc trưng: ${p.tags.join(", ")}` : "";
        tripCtx += `\n\n★ THÔNG TIN CHI TIẾT VỀ ĐỊA ĐIỂM / HOẠT ĐỘNG DU KHÁCH ĐANG HỎI:
- Tên: ${pName} (${p.category || "Hoạt động"})
- Giới thiệu / Trải nghiệm: ${pDesc}
- Nguồn dữ liệu: ${isCustomUnverified ? "MỤC TỰ THÊM, CHƯA XÁC MINH" : "địa điểm trong cơ sở dữ liệu"}
${pPrice}
${pAddr}
${pTags}`;
      }
    }
  }
  // Trả lời trực tiếp nếu lịch trình đang trống mà khách hỏi mục đắt nhất/rẻ nhất trong lịch trình
  if (opts.itineraryId && tripCtx) {
    const msgNormEmpty = (message || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/\bnaht\b/g, "nhat");
    const isAskingTripCostItem = /dat nhat|mac nhat|cao nhat|re nhat|thap nhat|nhieu tien nhat|ton nhat/.test(msgNormEmpty) && !/goi y|tim|trong kho|csdl|du lieu/.test(msgNormEmpty);
    const hasAnyActivity = !tripCtx.includes("(Chưa có hoạt động)") || /\[(?:MORNING|NOON|AFTERNOON|EVENING|NIGHT|RESTAURANT|ATTRACTION|ACTIVITY|HOTEL)\]/.test(tripCtx);
    if (isAskingTripCostItem && !hasAnyActivity) {
      const emptyReply = "Lịch trình hiện tại của bạn đang trống (chưa có hoạt động hay lưu trú nào), nên chưa có mục đắt nhất. Bạn hãy thêm hoạt động vào các ngày trước nhé!";
      appendHistory(sessionId, { role: "user", content: message });
      appendHistory(sessionId, { role: "assistant", content: emptyReply });
      return emptyReply;
    }
  }

  if (!city) city = cityFromMessage(message);

  // Candidate cùng thành phố theo tiêu chí retrieval do Agent quyết định
  const searchCriteria = opts.searchCriteria || parseSearchCriteria(undefined, message);
  let places: any[] = [];
  if (city) {
    places = await retrievePlaces(city, searchCriteria, { take: 20 });
  }
  if (!places.length && city) {
    places = await prisma.place.findMany({
      where: { city: { equals: city, mode: "insensitive" } },
      orderBy: { avgPriceVnd: { sort: "asc", nulls: "last" } },
      take: 20,
    });
  } else if (!places.length && !city) {
    places = await prisma.place.findMany({ take: 20 });
  }

  if (currentHotelReply) {
    appendHistory(sessionId, { role: "user", content: message });
    appendHistory(sessionId, { role: "assistant", content: currentHotelReply });
    return currentHotelReply;
  }

  // Kết quả truy xuất theo tiêu chí rõ ràng phải được trả thẳng từ DB.
  // LLM chỉ diễn giải khi không có truy vấn xếp hạng/lọc xác định, tránh đảo nghĩa
  // "đắt nhất" thành "rẻ nhất" hoặc bịa giá/khách sạn không có trong kho.
  if (opts.searchCriteria?.category && opts.searchCriteria?.sortBy && places.length) {
    const labels: Record<string, string> = {
      PRICE_DESC: "cao nhất",
      PRICE_ASC: "thấp nhất",
      RATING_DESC: "được đánh giá cao",
      DISTANCE_ASC: "gần nhất",
    };
    const label = labels[opts.searchCriteria.sortBy] || "phù hợp";
    const details = places.slice(0, 3).map((p, index) => {
      const price = p.avgPriceVnd ?? p.entryFee;
      const priceText = typeof price === "number" ? `~${price.toLocaleString("vi-VN")}đ${p.category === "HOTEL" ? "/đêm" : ""}` : "chưa có giá";
      return `${index + 1}. ${p.name} — ${priceText}${p.address ? ` (${p.address})` : ""}`;
    });
    const categoryLabel = opts.searchCriteria.category === "HOTEL" ? "khách sạn/lưu trú" : "địa điểm";
    const reply = `Các ${categoryLabel} ${label} trong dữ liệu ${city || "hiện có"} là:\n${details.join("\n")}\n\nĐây là dữ liệu tra từ kho địa điểm. Nếu muốn thay vào lịch trình, bạn nói rõ đổi toàn bộ chuyến hay chỉ một đêm nhé.`;
    appendHistory(sessionId, { role: "user", content: message });
    appendHistory(sessionId, { role: "assistant", content: reply });
    return reply;
  }

  const ctx = places
    .map((p) => {
      const distStr = p.distanceKm !== undefined ? `, cách điểm mốc ~${p.distanceKm}km` : "";
      const ratingStr = p.rating ? `, ${p.rating}★` : "";
      const priceStr = p.avgPriceVnd ? `${p.avgPriceVnd.toLocaleString()}đ` : (p.entryFee === 0 || p.avgPriceVnd === 0 ? "miễn phí" : "chưa rõ giá");
      const tagStr = p.tags?.length ? `, tags: [${p.tags.slice(0, 3).join(", ")}]` : "";
      return `- ${p.name} (${p.category}, giá: ${priceStr}${ratingStr}${distStr}${tagStr})`;
    })
    .join("\n");

  const prompt = `DANH TÍNH & XƯNG HÔ (Identity & Tone):
- BẠN LÀ TRỢ LÝ DU LỊCH THÔNG MINH của Travel AI Planner.
- ĐẠI TỪ XƯNG HÔ: BẮT BUỘC xưng là "Tôi" hoặc "Mình", gọi khách là "Bạn". TUYỆT ĐỐI KHÔNG BAO GIỜ nói "Bạn là trợ lý du lịch..." khi khách hỏi về danh tính của bạn.
- CHỈ trả lời câu chào giới thiệu bản thân ("Dạ mình là Trợ lý Du lịch thông minh...") khi khách thực sự hỏi "bạn là ai", "bạn là gì", "giới thiệu bản thân" hoặc chào hỏi đơn thuần. TUYỆT ĐỐI KHÔNG trả lời câu giới thiệu bản thân khi khách đang hỏi về lịch trình, giá cả, "cái nào đắt nhất" hay "hoạt động ngày X là gì".

QUY TẮC AN TOÀN & TRẢ LỜI:
- BẠN LÀ KÊNH TƯ VẤN THÔNG TIN, KHÔNG TRỰC TIẾP GHI/SỬA DATABASE: TUYỆT ĐỐI KHÔNG NÓI "Mình đã cập nhật lịch trình", "Đã cập nhật lịch trình của bạn". Nếu khách đồng ý đổi hoặc muốn áp dụng, hãy hướng dẫn khách: "Bạn có thể gõ 'Đổi [Tên cũ] thành [Tên mới]' hoặc bấm nút xác nhận trên màn hình để hệ thống tự động cập nhật nhé!"
- ĐÚNG LOẠI HÌNH ĐỊA ĐIỂM: Khi khách hỏi "quán ăn", "chỗ ăn", "quán nào", "bữa trưa", "bữa tối", CHỈ ĐƯỢC gợi ý quán ăn / nhà hàng (RESTAURANT); TUYỆT ĐỐI KHÔNG gợi ý bảo tàng, khu du lịch, vườn dâu hay quán cà phê để thay cho bữa ăn chính.
- GIỚI HẠN PHẠM VI (Domain Guardrail): Bạn CHUYÊN BIỆT về du lịch, ẩm thực, lưu trú, văn hóa địa phương và lịch trình di chuyển. Nếu khách hỏi những chủ đề hoàn toàn nằm ngoài phạm vi này (như lập trình/viết code, giải bài tập toán học, chẩn đoán y tế, tài chính đầu tư, chính trị...), hãy lịch sự từ chối và khéo léo hướng người dùng quay lại kế hoạch du lịch (ví dụ: "Dạ mình là trợ lý du lịch của Travel AI Planner nên chỉ có thể hỗ trợ bạn về địa điểm, ăn uống và lịch trình thôi ạ! Bạn có cần mình gợi ý thêm gì cho chuyến đi không?").
- Trả lời trực tiếp câu hỏi của khách trước; TUYỆT ĐỐI KHÔNG tự ý chỉnh sửa lịch trình khi khách chỉ đang hỏi, tư vấn hoặc tìm kiếm thông tin.
- Khi du khách hỏi tư vấn hoặc tìm quán/điểm thỏa mãn tiêu chí (giá cả, địa điểm, khoảng cách, loại hình), hãy chọn lọc và giới thiệu các địa điểm phù hợp nhất từ danh sách bên dưới kèm theo mức giá cụ thể và lý do gợi ý.
- Nếu khách muốn thêm hoặc thay đổi vào lịch trình sau khi nghe tư vấn, hãy nhẹ nhàng nhắc khách chỉ cần xác nhận ngày và khung giờ muốn đi.
- KẾT HỢP KIẾN THỨC LLM VÀ DỮ LIỆU CSDL (Hybrid Knowledge):
  + Đối với việc GIẢI THÍCH, MÔ TẢ TRẢI NGHIỆM, TƯ VẤN CẢM NHẬN, KINH NGHIỆM THỰC TẾ: Hãy tận dụng tối đa vốn kiến thức du lịch phong phú sẵn có của bạn để giải thích chi tiết, cuốn hút và sống động (ví dụ: trò trượt máng Alpine Coaster hoạt động thế nào, cảm giác trượt xuyên rừng thông ra sao; món lẩu gà lá é ăn kèm muối tiêu ớt xanh ngon thế nào; quán cafe có view gì...). Kể cả khi dữ liệu CSDL chỉ có tên hoặc mô tả ngắn, bạn hoàn toàn được tự do dùng kiến thức du lịch chuyên gia của mình để trả lời du khách.
  + Đối với việc ĐỀ XUẤT ĐỊA ĐIỂM MỚI ĐỂ THAY HOẶC THÊM VÀO LỊCH TRÌNH: BẮT BUỘC CHỈ ĐƯỢC gợi ý các địa điểm CÓ TRONG DANH SÁCH DỮ LIỆU CSDL BÊN DƯỚI; TUYỆT ĐỐI KHÔNG tự bịa hoặc gợi ý địa điểm ngoài danh sách này để đảm bảo hệ thống có mã ID, toạ độ GPS chính xác và tối ưu hóa lộ trình.
- Khi khách hỏi về chi phí, giá cả, hoạt động đắt nhất/rẻ nhất ("cái nào đắt nhất", "cái nào mắc nhất", "quán nào rẻ nhất..."):
  + BẮT BUỘC TRA CỨU MỤC "Lịch trình đang mở" và dòng "Hoạt động đắt nhất trong lịch trình hiện tại" ở trên.
  + TUYỆT ĐỐI CHỈ TÌM VÀ NÊU ĐỊA ĐIỂM ĐANG CÓ TRONG LỊCH TRÌNH CÁC NGÀY.
  + TUYỆT ĐỐI KHÔNG lấy các địa điểm ở mục "Địa điểm gợi ý trong kho CSDL" (như resort hay khách sạn cao cấp) để trả lời là "có trong lịch trình". Mục đó chỉ dùng để tham khảo khi khách yêu cầu gợi ý địa điểm mới.
- KHI KHÁCH HỎI VỀ ĐỊA ĐIỂM / HOẠT ĐỘNG CỤ THỂ ("là gì", "là sao", "hoạt động đó là gì", "có gì chơi", "ăn gì ngon", "giới thiệu..."):
  + Hãy giải thích chi tiết, sinh động, thực tế và nhiệt tình về hoạt động/địa điểm đó (dựa vào mục "★ THÔNG TIN CHI TIẾT VỀ ĐỊA ĐIỂM / HOẠT ĐỘNG DU KHÁCH ĐANG HỎI" ở trên hoặc kiến thức du lịch phong phú của bạn).
  + Nêu rõ trải nghiệm thực tế có gì đặc sắc (VD: Trượt Máng Alpine Coaster Datanla là máng trượt uốn lượn xuyên rừng thông dài nhất Đông Nam Á, xe trượt có cần gạt phanh tay tự điều chỉnh tốc độ, vừa lượn quanh co vừa chiêm ngưỡng thác Datanla rất kích thích và thú vị...), cảm giác trải nghiệm, đối tượng phù hợp, lưu ý an toàn.
  + TUYỆT ĐỐI KHÔNG hỏi ngược lại "Bạn đang hỏi về hoạt động nào cụ thể?" khi du khách dùng từ "hoạt động đó / quán đó" hoặc nhắc tên hoạt động có trong lịch trình hay tin nhắn vừa qua.
  + Nếu mục "Nguồn dữ liệu" là "MỤC TỰ THÊM, CHƯA XÁC MINH", phải trả lời ngắn gọn: đây là mục do người dùng tự thêm, hệ thống không có thông tin đáng tin cậy để mô tả. Mời người dùng đổi tên hoặc ghim một địa điểm thật. TUYỆT ĐỐI KHÔNG bịa mô tả, không suy luận đó là điểm đến tại thành phố nào.
  + Quy tắc này cũng áp dụng nếu khách tham chiếu theo vị trí trong lịch trình, như "hoạt động cuối ngày 2": hãy kiểm tra nhãn "mục tự thêm" ở dòng đó trước khi trả lời.
- ĐỊNH DẠNG ĐẦU RA: TRẢ VỀ VĂN BẢN TỰ NHIÊN THUẦN TÚY (Plain text), TUYỆT ĐỐI KHÔNG bọc trong JSON {"response": "..."} hay markdown code fence.

${tripCtx ? tripCtx + "\n\n" : ""}Danh sách địa điểm gợi ý trong kho CSDL${city ? ` (${city})` : ""} (CHỈ DÙNG ĐỂ GỢI Ý THAY THẾ/THÊM MỚI, KHÔNG PHẢI LỊCH TRÌNH HIỆN TẠI):
${ctx || "(chưa có dữ liệu)"}

${transcript ? `Lịch sử hội thoại:\n${transcript}\n\n` : ""}Khách: ${message}`;

  let reply: string;
  try {
    reply = await callLLM(prompt, { maxTokens: 900, temperature: 0.3 });

    // Trích xuất nếu LLM trả về JSON (vd {"response": "..."} hoặc {"suggestions": [...]})
    let trimmed = reply.trim();
    trimmed = trimmed.replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/i, "$1").trim();
    if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
      try {
        const parsed = JSON.parse(trimmed);
        if (typeof parsed.response === "string" && parsed.response.trim()) {
          reply = parsed.response.trim();
        } else if (typeof parsed.message === "string" && parsed.message.trim()) {
          reply = parsed.message.trim();
        } else if (typeof parsed.text === "string" && parsed.text.trim()) {
          reply = parsed.text.trim();
        } else if (typeof parsed.reply === "string" && parsed.reply.trim()) {
          reply = parsed.reply.trim();
        } else if (Array.isArray(parsed.suggestions)) {
          if (parsed.suggestions.length > 0) {
            const names = parsed.suggestions
              .map((s: any) => (typeof s === "string" ? s : s.name))
              .filter(Boolean);
            reply = `Rất hợp lý bạn nhé! Vào đêm cuối, bạn có thể ghé **${names.join(", ")}** để dạo chơi, thưởng thức ẩm thực đêm và mua quà lưu niệm mang về. Nếu bạn muốn thêm vào lịch trình, cứ bảo mình nhé!`;
          } else {
            reply = `Kế hoạch đi dạo và mua sắm quà lưu niệm vào đêm cuối rất hợp lý bạn nhé! Nếu bạn muốn mình đưa địa điểm này vào lịch trình, bạn chỉ cần xác nhận nhé.`;
          }
        }
      } catch {
        /* giữ nguyên text nếu parse thất bại */
      }
    }
  } catch (err: any) {
    console.warn("[chatWithContext] Lỗi gọi LLM:", err?.message || err);
    reply = "Mình chưa thể phân tích yêu cầu lúc này. Bạn thử lại sau ít phút nhé.";
  }

  appendHistory(sessionId, { role: "user", content: message });
  appendHistory(sessionId, { role: "assistant", content: reply });
  return reply;
}
