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
  mustVisitTerms: string[],
  placeToAlias: Map<string, string>
): string {
  if (places.length === 0) return "";
  const lines = places.map((p) => {
    const pText = textOf(p);
    const matchMeal = allPrefs.some((pref) => pText.includes(pref));
    const matchVisit = mustVisitTerms.some((term) => pText.includes(term));
    return formatCandidateWithFeatures(p, matchVisit, matchMeal, placeToAlias.get(p.id));
  });
  return `  ${label} (${places.length} candidates):\n${lines.join("\n")}`;
}

function buildPartitionedCandidateBlock(
  pool: PlacePool,
  days: number,
  allPrefs: string[],
  mustVisitTerms: string[],
  placeToAlias: Map<string, string>
): string {
  const numDays = Math.max(1, days);
  if (numDays === 1) {
    return [
      buildCandidateBlock("MAIN_DINING (cho lunch, dinner)", pool.mainDining, allPrefs, mustVisitTerms, placeToAlias),
      buildCandidateBlock("CAFE_SNACK (cho breakfast, afternoon_snack)", pool.cafeAndSnacks, allPrefs, mustVisitTerms, placeToAlias),
      buildCandidateBlock("ATTRACTIONS (cho morning/afternoon/evening activity)", pool.attractions, allPrefs, mustVisitTerms, placeToAlias),
    ]
      .filter(Boolean)
      .join("\n\n");
  }

  // Multi-day trip: Phân bổ Round-Robin để mọi ngày đều nhận được ứng viên điểm cao/món ăn khớp nhất
  const blocks: string[] = [];
  const pickRoundRobin = <T>(arr: T[], dayIdx: number) =>
    arr.filter((_, i) => i % numDays === dayIdx - 1);

  for (let d = 1; d <= numDays; d++) {
    const dayMain = pickRoundRobin(pool.mainDining, d);
    const dayCafe = pickRoundRobin(pool.cafeAndSnacks, d);
    const dayAttr = pickRoundRobin(pool.attractions, d);

    const lines: string[] = [
      `  [DANH MỤC ĐỊA ĐIỂM DÀNH RIÊNG CHO NGÀY ${d} (BẮT BUỘC CHỌN TỪ ĐÂY)]:`,
      `    * MAIN_DINING (Bữa trưa & Bữa tối):`,
      ...dayMain.map((p) => "      " + formatCandidateWithFeatures(p, mustVisitTerms.some((t) => textOf(p).includes(t)), allPrefs.some((m) => textOf(p).includes(m)), placeToAlias.get(p.id))),
      `    * CAFE_SNACK (Bữa sáng & Ăn xế):`,
      ...dayCafe.map((p) => "      " + formatCandidateWithFeatures(p, false, allPrefs.some((m) => textOf(p).includes(m)), placeToAlias.get(p.id))),
      `    * ATTRACTIONS (Hoạt động tham quan & trải nghiệm):`,
      ...dayAttr.map((p) => "      " + formatCandidateWithFeatures(p, mustVisitTerms.some((t) => textOf(p).includes(t)), false, placeToAlias.get(p.id))),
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

  // Gán short aliases (P1, P2, P3...) để giảm 25-30% token và tránh lỗi copy cuid
  const placeToAlias = new Map<string, string>();
  const aliasToPlace = new Map<string, Place>();
  let aliasCounter = 1;

  const registerPlace = (p: Place) => {
    if (!placeToAlias.has(p.id)) {
      const alias = `P${aliasCounter++}`;
      placeToAlias.set(p.id, alias);
      aliasToPlace.set(alias, p);
      aliasToPlace.set(p.id, p);
      aliasToPlace.set(p.name.toLowerCase().trim(), p);
    }
  };

  pool.hotels.forEach(registerPlace);
  pool.mainDining.forEach(registerPlace);
  pool.cafeAndSnacks.forEach(registerPlace);
  pool.attractions.forEach(registerPlace);

  // Nếu số ngày >= 3, thực hiện Parallel Planner (chia theo từng ngày) để tăng tốc và tránh nghẽn context
  if (intent.days >= 3 && templates.length >= 3) {
    try {
      console.log(`⚡ [PlannerAgent] Kích hoạt Parallel Planner song song cho ${templates.length} ngày...`);
      const dayPromises = templates.map(async (tmpl) => {
        const singleSlotDesc = `Ngày ${tmpl.dayIndex}:\n` +
          tmpl.slots
            .map((s) => `    ${s.slot} (${s.time}) ← ${s.source.toUpperCase()}${s.required ? " [BẮT BUỘC]" : " [Tùy chọn]"}`)
            .join("\n");

        // Candidates partition cho ngày này
        const dayMainDining = pool.mainDining.filter((_, idx) => idx % templates.length === tmpl.dayIndex - 1);
        const dayCafe = pool.cafeAndSnacks.filter((_, idx) => idx % templates.length === tmpl.dayIndex - 1);
        const dayAttractions = pool.attractions.filter((_, idx) => idx % templates.length === tmpl.dayIndex - 1);

        const dayPoolBlock = [
          buildCandidateBlock(`MAIN_DINING (cho Ngày ${tmpl.dayIndex})`, dayMainDining.length ? dayMainDining : pool.mainDining, allPrefs, mustVisitTerms, placeToAlias),
          buildCandidateBlock(`CAFE_SNACK (cho Ngày ${tmpl.dayIndex})`, dayCafe.length ? dayCafe : pool.cafeAndSnacks, allPrefs, mustVisitTerms, placeToAlias),
          buildCandidateBlock(`ATTRACTIONS (cho Ngày ${tmpl.dayIndex})`, dayAttractions.length ? dayAttractions : pool.attractions, allPrefs, mustVisitTerms, placeToAlias),
        ].filter(Boolean).join("\n\n");

        const slotList = tmpl.slots
          .map((s) => `        { "slot": "${s.slot}", "placeId": "P1 hoặc tên địa điểm", "note": "Tên món/hoạt động ngắn gọn" }`)
          .join(",\n");

        const dayPrompt = `BẠN LÀ CHUYÊN GIA THIẾT KẾ LỊCH TRÌNH DU LỊCH.
Nhiệm vụ: Lên lịch trình chi tiết và hài hòa cho RIÊNG NGÀY ${tmpl.dayIndex} tại ${intent.city}.
Sở thích: ${intent.interests.join(", ") || "Khám phá"} | Vibe: ${intent.vibe}

KHO ĐỊA ĐIỂM DÀNH RIÊNG CHO NGÀY ${tmpl.dayIndex}:
${dayPoolBlock}

KHUNG THỜI GIAN NGÀY ${tmpl.dayIndex}:
${singleSlotDesc}

YÊU CẦU:
1. Không lặp lại quán ăn giữa trưa và tối.
2. Slot evening_activity bắt buộc chọn địa điểm mở buổi tối.
3. placeId điền mã ngắn (P1, P2...) hoặc tên chính xác từ kho trên.

ĐỊNH DẠNG ĐẦU RA (CHỈ TRẢ VỀ JSON THUẦN HỢP LỆ CHO NGÀY ${tmpl.dayIndex}):
{
  "dayIndex": ${tmpl.dayIndex},
  "theme": "Chủ đề hấp dẫn Ngày ${tmpl.dayIndex}",
  "assignments": [
${slotList}
  ]
}`;

        return callLLMForJSON<any>(dayPrompt, { maxTokens: 600, temperature: 0.2 });
      });

      const dayResults = await Promise.all(dayPromises);
      const validDays = dayResults
        .filter((d) => d && (d.dayIndex || Array.isArray(d.assignments)))
        .map((d, i) => ({
          dayIndex: d.dayIndex || templates[i].dayIndex,
          theme: d.theme || `Khám phá ${intent.city} Ngày ${i + 1}`,
          assignments: Array.isArray(d.assignments) ? d.assignments : [],
        }));

      if (validDays.length === templates.length) {
        // Map alias lại cho validDays
        for (const day of validDays) {
          for (const a of day.assignments) {
            if (a.placeId) {
              const cleaned = a.placeId.trim().replace(/^\[|\]$/g, "");
              const matched =
                aliasToPlace.get(cleaned.toUpperCase()) ||
                aliasToPlace.get(cleaned) ||
                aliasToPlace.get(cleaned.toLowerCase());
              if (matched) a.placeId = matched.id;
            }
          }
        }
        console.log(`⚡ [PlannerAgent] Parallel Planner hoàn tất thành công cả ${validDays.length} ngày!`);
        return {
          title: `Hành trình ${intent.city}: ${intent.vibe}`,
          overviewStory: `Trải nghiệm trọn vẹn vẻ đẹp, ẩm thực và văn hóa ${intent.city} trong ${intent.days} ngày được thiết kế riêng cho bạn.`,
          days: validDays,
        };
      }
      console.warn("⚠️ [PlannerAgent] Parallel Planner trả về thiếu ngày, fallback về Single-Prompt...");
    } catch (err: any) {
      console.warn(`⚠️ [PlannerAgent] Parallel Planner gặp lỗi: ${err?.message}, chuyển sang Single-Prompt`);
    }
  }

  const poolBlock = buildPartitionedCandidateBlock(pool, intent.days, allPrefs, mustVisitTerms, placeToAlias);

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
            `        { "slot": "${s.slot}", "placeId": "P1 hoặc tên địa điểm", "note": "Tên món/hoạt động ngắn gọn" }`
        )
        .join(",\n");
      return `    {
      "dayIndex": ${t.dayIndex},
      "theme": "Chủ đề Ngày ${t.dayIndex}",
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
1. TƯ DUY KỂ CHUYỆN (STORYTELLING):
   - "title": tên chuyến đi gợi cảm hứng.
   - "overviewStory": 1-2 câu truyền cảm hứng về hành trình.
   - Mỗi ngày PHẢI có "theme" riêng biệt. Không sao chép từ ngày khác.

2. THUYẾT MINH LÝ DO & MẸO TRẢI NGHIỆM (OPTIONAL — điền nếu còn token):
   - "rationale": lý do chọn điểm (~8-10 từ).
   - "experienceTip": bí kíp thực tế (~8-10 từ).

3. ĐẢM BẢO TÍNH KHẢ THI & CHỐNG TRÙNG LẶP TUYỆT ĐỐI (GROUNDING & DIVERSITY):
   - NGUYÊN TẮC CHỐNG TRÙNG LẶP:
     + TRONG CÙNG 1 NGÀY: Bữa trưa ("lunch") và Bữa tối ("dinner") BẮT BUỘC là 2 quán khác nhau! Bữa sáng và Ăn xế là 2 quán khác nhau! Hoạt động sáng, chiều và tối là 3 điểm khác nhau! Tuyệt đối không chọn cùng 1 quán cho 2 slot trong một ngày!
     + GIỮA CÁC NGÀY KHÁC NHAU: Khi chọn địa điểm cho Ngày 1, BẮT BUỘC chọn trong [DANH MỤC ĐỊA ĐIỂM DÀNH RIÊNG CHO NGÀY 1]. Ngày 2 chọn trong [DANH MỤC DÀNH RIÊNG CHO NGÀY 2]. Ngày 3 chọn trong [DANH MỤC DÀNH RIÊNG CHO NGÀY 3]. Tuyệt đối không chọn lại quán của ngày khác!
   - QUY TẮC KHUNG GIỜ HOẠT ĐỘNG:
     + Slot "evening_activity" (20:00 buổi tối): BẮT BUỘC CHỈ CHỌN các điểm mở cửa buổi tối [Tối] (như Chợ Đêm, Quảng Trường, Cafe ngắm cảnh đêm...). TUYỆT ĐỐI KHÔNG xếp các điểm chỉ mở ban ngày (bảo tàng, thác nước, đồi hoa đóng cửa lúc 17:00) vào buổi tối 20:00!
   - "placeId": Điền mã ngắn gọn (ví dụ P1, P2...) HOẶC tên chính xác của địa điểm từ Candidate Pool:
     + breakfast, afternoon_snack: Chọn từ CAFE_SNACK
     + lunch, dinner: Chọn từ MAIN_DINING
     + morning_activity, afternoon_activity, evening_activity: Chọn từ ATTRACTIONS (hoặc cafe ngắm cảnh/chợ đêm)
   - BẮT BUỘC sinh đầy đủ toàn bộ ${intent.days} ngày (từ Ngày 1 đến Ngày ${intent.days}) trong mảng "days", tuyệt đối không được dừng hay bỏ sót ngày nào.

═══ ĐỊNH DẠNG ĐẦU RA (CHỈ TRẢ VỀ JSON THUẦN HỢP LỆ, ĐỦ ${intent.days} NGÀY — KHÔNG THÊM VĂN BẢN NGOÀI JSON) ═══
{
  "title": "Tên chuyến đi gợi cảm (Ví dụ: 'Đà Lạt - Sương Mù & Hương Cà Phê Mây')",
  "overviewStory": "Lời tựa 2-3 câu thuyết minh bức tranh tổng thể của chuyến đi dành riêng cho khách",
  "days": [
${expectedDaysSkeleton}
  ]
}`;

  try {
    const dynamicMaxTokens = Math.min(2500, Math.max(1200, (intent.days || 3) * 450 + 450));
    const result = await callLLMForJSON<LLMResponse>(prompt, { maxTokens: dynamicMaxTokens, temperature: 0.2 });
    
    // Map short aliases (P1, P2...) và tên quán trở lại thành placeId chuẩn trong CSDL
    if (result && Array.isArray(result.days)) {
      for (const day of result.days) {
        if (Array.isArray(day.assignments)) {
          for (const a of day.assignments) {
            if (a.placeId) {
              const cleaned = a.placeId.trim().replace(/^\[|\]$/g, "");
              const matched =
                aliasToPlace.get(cleaned.toUpperCase()) ||
                aliasToPlace.get(cleaned) ||
                aliasToPlace.get(cleaned.toLowerCase());
              if (matched) {
                a.placeId = matched.id;
              }
            }
          }
        }
      }
    }

    console.log(`✅ [PlannerAgent] LLM returned ${result?.days?.length || 0} days, title: "${result?.title}"`);
    return result;
  } catch (err: any) {
    console.error(`❌ [PlannerAgent] Lỗi gọi LLM hoặc parse JSON: ${err?.message}`);
    return { title: `Chuyến đi ${intent.city}`, days: [] };
  }
}
