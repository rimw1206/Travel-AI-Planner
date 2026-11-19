/**
 * Agent 2 — Planner (LLM)
 *
 * Nhận Candidate Pool và sinh lịch trình draft.
 * Closed-world: chỉ dùng placeId từ pool.
 * Anti-duplicate: mỗi placeId chỉ xuất hiện 1 lần.
 * Slot-specific meal preferences.
 */

import { Place } from "@prisma/client";
import { callLLMForJSON } from "../llmService";
import {
  ExtractedIntent,
  PlacePool,
  DayTemplate,
  LLMResponse,
  textOf,
} from "./types";
import { formatCityRhythmForPrompt } from "./cityProfiles";
import { formatCandidateWithFeatures } from "./poiEnricher";

function buildCandidateBlock(
  label: string,
  places: Place[],
  allPrefs: string[],
  mustVisitTerms: string[]
): string {
  if (places.length === 0) return "";
  const lines = places.map((p) => {
    const pText = textOf(p);
    const matchMeal = allPrefs.some((pref) => pText.includes(pref));
    const matchVisit = mustVisitTerms.some((term) => pText.includes(term));
    return formatCandidateWithFeatures(p, matchVisit, matchMeal);
  });
  return `  ${label} (${places.length} candidates):\n${lines.join("\n")}`;
}

function buildPartitionedCandidateBlock(
  pool: PlacePool,
  days: number,
  allPrefs: string[],
  mustVisitTerms: string[]
): string {
  const numDays = Math.max(1, days);
  if (numDays === 1) {
    return [
      buildCandidateBlock("MAIN_DINING (cho lunch, dinner)", pool.mainDining, allPrefs, mustVisitTerms),
      buildCandidateBlock("CAFE_SNACK (cho breakfast, afternoon_snack)", pool.cafeAndSnacks, allPrefs, mustVisitTerms),
      buildCandidateBlock("ATTRACTIONS (cho morning/afternoon/evening activity)", pool.attractions, allPrefs, mustVisitTerms),
    ]
      .filter(Boolean)
      .join("\n\n");
  }

  // Multi-day trip: Phân bổ Candidate theo từng ngày để LLM không bao giờ bị trùng lặp chéo giữa các ngày
  const blocks: string[] = [];
  const mainChunk = Math.ceil(pool.mainDining.length / numDays);
  const cafeChunk = Math.ceil(pool.cafeAndSnacks.length / numDays);
  const attrChunk = Math.ceil(pool.attractions.length / numDays);

  for (let d = 1; d <= numDays; d++) {
    const dayMain = pool.mainDining.slice((d - 1) * mainChunk, d * mainChunk);
    const dayCafe = pool.cafeAndSnacks.slice((d - 1) * cafeChunk, d * cafeChunk);
    const dayAttr = pool.attractions.slice((d - 1) * attrChunk, d * attrChunk);

    const lines: string[] = [
      `  [DANH MỤC ĐỊA ĐIỂM DÀNH RIÊNG CHO NGÀY ${d} (BẮT BUỘC CHỌN TỪ ĐÂY)]:`,
      `    * MAIN_DINING (Bữa trưa & Bữa tối):`,
      ...dayMain.map((p) => "      " + formatCandidateWithFeatures(p, mustVisitTerms.some((t) => textOf(p).includes(t)), allPrefs.some((m) => textOf(p).includes(m)))),
      `    * CAFE_SNACK (Bữa sáng & Ăn xế):`,
      ...dayCafe.map((p) => "      " + formatCandidateWithFeatures(p, false, allPrefs.some((m) => textOf(p).includes(m)))),
      `    * ATTRACTIONS (Hoạt động tham quan & trải nghiệm):`,
      ...dayAttr.map((p) => "      " + formatCandidateWithFeatures(p, mustVisitTerms.some((t) => textOf(p).includes(t)), false)),
    ];
    blocks.push(lines.join("\n"));
  }

  return blocks.join("\n\n");
}

export async function runPlanner(
  intent: ExtractedIntent,
  pool: PlacePool,
  templates: DayTemplate[]
): Promise<LLMResponse> {
  const allPrefs = [
    ...intent.mealPreferences.breakfast,
    ...intent.mealPreferences.lunch,
    ...intent.mealPreferences.dinner,
    ...intent.mealPreferences.general,
  ].map((p) => p.toLowerCase());

  const mustVisitTerms = [
    ...(intent.mustVisitPlaces || []),
    ...(intent.activityPreferences?.evening || []),
    ...(intent.activityPreferences?.morning || []),
    ...(intent.activityPreferences?.afternoon || []),
  ].map((t) => t.toLowerCase());

  const poolBlock = buildPartitionedCandidateBlock(pool, intent.days, allPrefs, mustVisitTerms);

  const slotDesc = templates
    .map(
      (t) =>
        `Ngày ${t.dayIndex}:\n` +
        t.slots
          .map((s) => `    ${s.slot} (${s.time}) ← ${s.source.toUpperCase()}${s.required ? " [BẮT BUỘC]" : " [Tùy chọn]"}`)
          .join("\n")
    )
    .join("\n");

  const notes: string[] = [];
  if (intent.mealPreferences.dinner.length > 0)
    notes.push(`Dinner PHẢI là: ${intent.mealPreferences.dinner.join(", ")}`);
  if (intent.mealPreferences.lunch.length > 0)
    notes.push(`Lunch PHẢI là: ${intent.mealPreferences.lunch.join(", ")}`);
  if (intent.mealPreferences.breakfast.length > 0)
    notes.push(`Breakfast PHẢI là: ${intent.mealPreferences.breakfast.join(", ")}`);
  if (intent.activityPreferences?.evening?.length > 0)
    notes.push(`Buổi tối (evening_activity) PHẢI là: ${intent.activityPreferences.evening.join(", ")}`);
  if (intent.mustVisitPlaces?.length > 0)
    notes.push(`Địa điểm BẮT BUỘC ghé thăm: ${intent.mustVisitPlaces.join(", ")}`);
  if (intent.dietaryRestrictions?.length > 0)
    notes.push(`RÀNG BUỘC ĂN UỐNG: ${intent.dietaryRestrictions.join(", ")}. TUYỆT ĐỐI KHÔNG chọn quán thuộc danh mục cấm này!`);

  const expectedDaysSkeleton = templates
    .map((t) => {
      const slotList = t.slots
        .map(
          (s) =>
            `        { "slot": "${s.slot}", "placeId": "ID hoặc tên địa điểm từ pool", "note": "Tên món/hoạt động", "rationale": "Lý do chọn súc tích (~10-15 từ)", "experienceTip": "Mẹo trải nghiệm (~10-15 từ)" }`
        )
        .join(",\n");
      return `    {
      "dayIndex": ${t.dayIndex},
      "theme": "Chủ đề độc bản của Ngày ${t.dayIndex} (KHÔNG sao chép ngày khác)",
      "pacingSummary": "Nhịp điệu trải nghiệm riêng của Ngày ${t.dayIndex}",
      "assignments": [\n${slotList}\n      ]
    }`;
    })
    .join(",\n");

  const prompt = `BẠN LÀ CHUYÊN GIA THIẾT KẾ TRẢI NGHIỆM DU LỊCH (TRAVEL EXPERIENCE DESIGNER & STORYTELLER).
Nhiệm vụ của bạn là kết nối các địa điểm đã được kiểm chứng thành một hành trình du lịch có "hồn", có chiều sâu cảm xúc, nhịp điệu hài hòa và mang đậm dấu ấn cá nhân của du khách.

═══ HỒ SƠ & MONG MUỐN CỦA DU KHÁCH ═══
Thành phố: ${intent.city}
Thời lượng: ${intent.days} ngày (BẮT BUỘC thiết kế trọn vẹn cả ${intent.days} ngày)
Số lượng du khách: ${intent.people} người
Phong cách & Vibe: ${intent.vibe}
Sở thích trọng tâm: ${intent.interests.join(", ") || "Khám phá tổng hợp"}
${notes.length > 0 ? "Yêu cầu đặc biệt từ du khách:\n" + notes.map((n) => `  * ${n}`).join("\n") : ""}

${formatCityRhythmForPrompt(intent.city)}

═══ KHO ĐỊA ĐIỂM ĐÃ KIỂM CHỨNG (CANDIDATE POOL) ═══
(Hệ thống backend đã xác thực tọa độ, tính có thật và mức giá của các địa điểm này. Bạn hãy lựa chọn từ danh sách này để đảm bảo tính khả thi thực tế):
${poolBlock}

═══ KHUNG THỜI GIAN THEO TỪNG NGÀY ═══
${slotDesc}

═══ NGUYÊN TẮC THIẾT KẾ HÀNH TRÌNH ═══
1. TƯ DUY KỂ CHUYỆN (STORYTELLING & PACING):
   - Đặt tiêu đề chuyến đi ("title") gợi cảm hứng và phong cách sống riêng.
   - Viết lời tựa ("overviewStory") gồm 2-3 câu truyền cảm hứng, giải thích tinh thần của hành trình này.
   - Mỗi ngày ("dayIndex") PHẢI CÓ chủ đề ("theme") và nhịp điệu ("pacingSummary") RIÊNG BIỆT. Tuyệt đối không sao chép cùng một câu từ Ngày 1 sang Ngày 2!

2. THUYẾT MINH LÝ DO & MẸO TRẢI NGHIỆM (REASONING & TIPS):
   - Với mỗi điểm đến trong "assignments", viết rõ:
     + "rationale": 1 câu súc tích (~10-15 từ) giải thích lý do vì sao bạn chọn điểm này cho du khách (liên kết với sở thích, phong cách hay thời điểm trong ngày).
     + "experienceTip": 1 bí kíp thực tế ngắn (~10-15 từ) (món ăn đặc sắc nên thử, thời điểm ánh sáng đẹp nhất, góc ngồi ngắm cảnh).

3. ĐẢM BẢO TÍNH KHẢ THI & CHỐNG TRÙNG LẶP TUYỆT ĐỐI (GROUNDING & DIVERSITY):
   - NGUYÊN TẮC CHỐNG TRÙNG LẶP:
     + TRONG CÙNG 1 NGÀY: Bữa trưa ("lunch") và Bữa tối ("dinner") BẮT BUỘC là 2 quán khác nhau! Bữa sáng và Ăn xế là 2 quán khác nhau! Hoạt động sáng, chiều và tối là 3 điểm khác nhau! Tuyệt đối không chọn cùng 1 quán cho 2 slot trong một ngày!
     + GIỮA CÁC NGÀY KHÁC NHAU: Khi chọn địa điểm cho Ngày 1, BẮT BUỘC chọn trong [DANH MỤC ĐỊA ĐIỂM DÀNH RIÊNG CHO NGÀY 1]. Ngày 2 chọn trong [DANH MỤC DÀNH RIÊNG CHO NGÀY 2]. Ngày 3 chọn trong [DANH MỤC DÀNH RIÊNG CHO NGÀY 3]. Tuyệt đối không chọn lại quán của ngày khác!
   - QUY TẮC KHUNG GIỜ HOẠT ĐỘNG:
     + Slot "evening_activity" (20:00 buổi tối): BẮT BUỘC CHỈ CHỌN các điểm mở cửa buổi tối [Tối] (như Chợ Đêm, Quảng Trường, Cafe ngắm cảnh đêm...). TUYỆT ĐỐI KHÔNG xếp các điểm chỉ mở ban ngày (bảo tàng, thác nước, đồi hoa đóng cửa lúc 17:00) vào buổi tối 20:00!
   - "placeId": Điền ID (ví dụ cl...) HOẶC tên chính xác của địa điểm từ Candidate Pool tương ứng:
     + breakfast, afternoon_snack: Chọn từ CAFE_SNACK
     + lunch, dinner: Chọn từ MAIN_DINING
     + morning_activity, afternoon_activity, evening_activity: Chọn từ ATTRACTIONS (hoặc cafe ngắm cảnh/chợ đêm)
   - BẮT BUỘC sinh đầy đủ toàn bộ ${intent.days} ngày (từ Ngày 1 đến Ngày ${intent.days}) trong mảng "days", tuyệt đối không được dừng hay bỏ sót ngày nào.

═══ ĐỊNH DẠNG ĐẦU RA (CHỈ TRẢ VỀ JSON THUẦN HỢP LỆ, ĐỦ ${intent.days} NGÀY) ═══
{
  "title": "Tên chuyến đi gợi cảm (Ví dụ: 'Đà Lạt - Sương Mù & Hương Cà Phê Mây')",
  "overviewStory": "Lời tựa 2-3 câu thuyết minh bức tranh tổng thể của chuyến đi dành riêng cho khách",
  "days": [
${expectedDaysSkeleton}
  ]
}`;

  try {
    return await callLLMForJSON<LLMResponse>(prompt, { maxTokens: 2200, temperature: 0.2 });
  } catch (err: any) {
    console.error(`❌ [PlannerAgent] Lỗi gọi LLM hoặc parse JSON: ${err?.message}`);
    return { title: `Chuyến đi ${intent.city}`, days: [] };
  }
}
