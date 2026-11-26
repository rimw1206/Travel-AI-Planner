/**
 * POI Feature Enricher — Grounded Features & Reasoning
 * 
 * Quản lý các đặc trưng có căn cứ của địa điểm:
 * - best_time: Khung thời gian vàng ("morning" | "afternoon" | "evening")
 * - highlights: Điểm nổi bật thực tế
 * - suitable_for: Nhóm trải nghiệm phù hợp
 * - visit_duration_mins: Thời lượng tham quan khuyến nghị
 * 
 * Hỗ trợ 2 cơ chế:
 * 1. Verified Dictionary cho các địa danh tiêu biểu (đã kiểm chứng thực tế).
 * 2. Rule-based Heuristic suy luận an toàn từ category/tags/name cho các địa điểm phổ thông.
 */

import { Place } from "@prisma/client";

export type TimeWindow = "morning" | "afternoon" | "evening";

export interface PlaceFeatures {
  best_time: TimeWindow[];
  highlights?: string;
  suitable_for?: string[];
  visit_duration_mins?: number;
  time_restricted?: boolean;
  verified_at?: string;
}

/**
 * Từ điển các địa danh nổi tiếng đã được kiểm chứng (Grounded & Verified)
 */
export const VERIFIED_LANDMARKS_FEATURES: Record<string, PlaceFeatures> = {
  // Đà Nẵng
  "cau rong": {
    best_time: ["evening"],
    highlights: "Cầu hình rồng phun lửa & phun nước 21:00 cuối tuần, view sông Hàn về đêm",
    suitable_for: ["check-in", "nightlife", "gia đình", "cặp đôi"],
    visit_duration_mins: 60,
    time_restricted: true,
    verified_at: "2026-10-17",
  },
  "cau vang ba na hills": {
    best_time: ["morning", "afternoon"],
    highlights: "Cây cầu nâng bởi hai bàn tay khổng lồ, sương mù và mây bồng bềnh",
    suitable_for: ["check-in", "ngắm cảnh", "chụp ảnh"],
    visit_duration_mins: 90,
    time_restricted: false,
    verified_at: "2026-10-17",
  },
  "ba na hills": {
    best_time: ["morning", "afternoon"],
    highlights: "Khu du lịch trên đỉnh Bà Nà, làng Pháp, khí hậu ôn đới mát mẻ (tour trọn ngày)",
    suitable_for: ["gia đình", "vui chơi", "chụp ảnh", "nghỉ dưỡng"],
    visit_duration_mins: 360,
    time_restricted: false,
    verified_at: "2026-10-17",
  },
  "bai bien my khe": {
    best_time: ["morning", "afternoon"],
    highlights: "Bãi biển đẹp nhất Đà Nẵng, cát trắng mịn, lý tưởng tắm biển sáng sớm hoặc chiều tà",
    suitable_for: ["tắm biển", "thư giãn", "thể thao nước"],
    visit_duration_mins: 120,
    time_restricted: false,
    verified_at: "2026-10-17",
  },
  "ban dao son tra": {
    best_time: ["morning", "afternoon"],
    highlights: "Cung đường biển nguyên sơ, ngắm hoàng hôn, cây đa ngàn năm, đỉnh Bàn Cờ",
    suitable_for: ["thiên nhiên", "khám phá", "phượt", "ngắm cảnh"],
    visit_duration_mins: 180,
    time_restricted: true, // Tránh đi đêm vì đường núi
    verified_at: "2026-10-17",
  },
  "chua linh ung son tra": {
    best_time: ["morning", "afternoon"],
    highlights: "Tượng Phật Bà Quan Âm cao 67m hướng ra biển, ngắm toàn cảnh vịnh Đà Nẵng",
    suitable_for: ["tâm linh", "văn hóa", "ngắm cảnh"],
    visit_duration_mins: 90,
    time_restricted: false,
    verified_at: "2026-10-17",
  },
  "bao tang cham": {
    best_time: ["morning", "afternoon"],
    highlights: "Bảo tàng điêu khắc Chăm Pa lớn nhất Việt Nam, hiện vật lịch sử quý giá",
    suitable_for: ["văn hóa", "lịch sử", "giáo dục"],
    visit_duration_mins: 90,
    time_restricted: false,
    verified_at: "2026-10-17",
  },
  "cho dem son tra": {
    best_time: ["evening"],
    highlights: "Chợ đêm sầm uất ngay chân Cầu Rồng, thiên đường hải sản và ăn vặt đêm",
    suitable_for: ["ẩm thực", "ăn vặt", "mua sắm", "nightlife"],
    visit_duration_mins: 90,
    time_restricted: true,
    verified_at: "2026-10-17",
  },
  "cho han": {
    best_time: ["morning", "afternoon"],
    highlights: "Chợ truyền thống lâu đời, mua đặc sản Đà Nẵng, chả bò, mắm dì Cẩn",
    suitable_for: ["mua sắm", "đặc sản", "văn hóa địa phương"],
    visit_duration_mins: 75,
    time_restricted: false,
    verified_at: "2026-10-17",
  },
  "cho con": {
    best_time: ["afternoon", "evening"],
    highlights: "Khu ẩm thực trong nhà nức tiếng với ốc hút, bánh xèo, bún mắm, chè",
    suitable_for: ["ẩm thực đường phố", "ăn vặt", "trải nghiệm địa phương"],
    visit_duration_mins: 75,
    time_restricted: false,
    verified_at: "2026-10-17",
  },
  "ngu hanh son": {
    best_time: ["morning", "afternoon"],
    highlights: "Quần thể 5 ngọn núi đá vôi, động Huyền Không huyền bí, làng đá mỹ nghệ Non Nước",
    suitable_for: ["leo núi", "tâm linh", "hang động"],
    visit_duration_mins: 150,
    time_restricted: false,
    verified_at: "2026-10-17",
  },

  // Đà Lạt
  "doi che cau dat": {
    best_time: ["morning"],
    highlights: "Săn mây bồng bềnh lúc bình minh (05:00 - 07:00), đồi chè xanh bạt ngàn",
    suitable_for: ["săn mây", "chụp ảnh", "thiên nhiên", "dậy sớm"],
    visit_duration_mins: 150,
    time_restricted: true,
    verified_at: "2026-10-17",
  },
  "cho dem da lat": {
    best_time: ["evening"],
    highlights: "Chợ đêm trung tâm se lạnh, thưởng thức bánh tráng nướng, sữa đậu nành nóng",
    suitable_for: ["ẩm thực đêm", "dạo phố", "mua sắm đồ len"],
    visit_duration_mins: 120,
    time_restricted: true,
    verified_at: "2026-10-17",
  },
  "ho xuan huong": {
    best_time: ["morning", "afternoon"],
    highlights: "Trái tim Đà Lạt, dạo bộ quanh hồ, đạp vịt hoặc đạp xe đôi ngắm cảnh",
    suitable_for: ["chill", "dạo bộ", "cặp đôi", "chụp ảnh"],
    visit_duration_mins: 60,
    time_restricted: false,
    verified_at: "2026-10-17",
  },
  "quang truong lam vien": {
    best_time: ["afternoon", "evening"],
    highlights: "Biểu tượng nụ hoa Atiso và hoa dã quỳ khổng lồ, view thẳng ra Hồ Xuân Hương",
    suitable_for: ["check-in", "trượt patin", "dạo chơi"],
    visit_duration_mins: 45,
    time_restricted: false,
    verified_at: "2026-10-17",
  },
  "ga da lat": {
    best_time: ["morning", "afternoon"],
    highlights: "Nhà ga cổ kính nhất Đông Dương, kiến trúc Art Deco kiểu Pháp",
    suitable_for: ["check-in hoài niệm", "lịch sử", "chụp ảnh"],
    visit_duration_mins: 60,
    time_restricted: false,
    verified_at: "2026-10-17",
  },
  "thac datanla": {
    best_time: ["morning", "afternoon"],
    highlights: "Hệ thống máng trượt xuyên rừng dài nhất Đông Nam Á, đu dây mạo hiểm High Rope",
    suitable_for: ["cảm giác mạnh", "thiên nhiên", "phiêu lưu"],
    visit_duration_mins: 150,
    time_restricted: false,
    verified_at: "2026-10-17",
  },

  // Hội An
  "pho co hoi an": {
    best_time: ["morning", "evening"],
    highlights: "Sáng sớm thanh bình tĩnh lặng; chiều tối lung linh ngập tràn đèn lồng",
    suitable_for: ["văn hóa", "di sản", "dạo bộ", "chụp ảnh"],
    visit_duration_mins: 180,
    time_restricted: false,
    verified_at: "2026-10-17",
  },
  "song hoai hoi an": {
    best_time: ["evening"],
    highlights: "Đi thuyền gỗ trên sông, thả đèn hoa đăng lung linh cầu may mắn",
    suitable_for: ["cặp đôi", "gia đình", "trải nghiệm đêm"],
    visit_duration_mins: 45,
    time_restricted: true,
    verified_at: "2026-10-17",
  },
};

/**
 * Chuẩn hóa tên địa điểm để so khớp
 */
function normalizeName(name: string): string {
  return (name || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}

/**
 * Suy luận an toàn đặc trưng địa điểm (Grounded + Rule-based Heuristics)
 */
export function inferPlaceFeatures(place: {
  name: string;
  category: string;
  tags?: string[];
  description?: string | null;
  features?: any;
}): PlaceFeatures {
  // 1. Nếu trong DB đã có features với best_time hợp lệ, ưu tiên dùng
  if (place.features && typeof place.features === "object") {
    const rawF = place.features as any;
    if (Array.isArray(rawF.best_time) && rawF.best_time.length > 0) {
      return {
        best_time: rawF.best_time,
        highlights: rawF.highlights || place.description || undefined,
        suitable_for: Array.isArray(rawF.suitable_for) ? rawF.suitable_for : undefined,
        visit_duration_mins: typeof rawF.visit_duration_mins === "number" ? rawF.visit_duration_mins : undefined,
        time_restricted: Boolean(rawF.time_restricted),
        verified_at: rawF.verified_at,
      };
    }
  }

  // 2. Tra cứu trong Từ điển địa danh đã xác minh (Verified Landmarks)
  const norm = normalizeName(place.name);
  for (const [key, verified] of Object.entries(VERIFIED_LANDMARKS_FEATURES)) {
    if (norm.includes(key)) {
      return verified;
    }
  }

  // 3. Quy tắc Heuristic an toàn dựa trên Danh mục, Tags và Tên
  const tags = (place.tags || []).map((t) => t.toLowerCase());
  const desc = (place.description || "").toLowerCase();
  const searchStr = `${norm} ${tags.join(" ")} ${desc}`;

  // Địa điểm chỉ hoạt động / phù hợp buổi tối (Nightlife, chợ đêm, pub, bar)
  // Dùng regex word boundary để tránh khớp nhầm: barista, barbecue, public
  const isNightOnly =
    searchStr.includes("chợ đêm") ||
    searchStr.includes("cho dem") ||
    searchStr.includes("night market") ||
    /\b(?:pub|beer pub|vũ trường|vu truong|nightclub|night club)\b/i.test(searchStr) ||
    /\b(?:bar|quán bar|cocktail bar|wine bar)\b(?!\s*(?:ista|becue|bq))/i.test(searchStr);

  if (isNightOnly) {
    return {
      best_time: ["evening"],
      highlights: "Hoạt động sôi nổi về đêm, ẩm thực & giải trí",
      suitable_for: ["nightlife", "ẩm thực", "giải trí"],
      visit_duration_mins: 90,
      time_restricted: true,
    };
  }

  // Địa điểm săn mây / đón bình minh (Sáng sớm)
  const isEarlyMorning =
    searchStr.includes("săn mây") ||
    searchStr.includes("san may") ||
    searchStr.includes("bình minh");

  if (isEarlyMorning) {
    return {
      best_time: ["morning"],
      highlights: "Đón bình minh, săn mây sáng sớm",
      suitable_for: ["thiên nhiên", "chụp ảnh", "săn mây"],
      visit_duration_mins: 120,
      time_restricted: true,
    };
  }

  // Bảo tàng, di tích lịch sử, chùa chiền (chủ yếu mở cửa ban ngày)
  const isCulturalDaytime =
    place.category === "ATTRACTION" &&
    (searchStr.includes("bảo tàng") ||
      searchStr.includes("bao tang") ||
      searchStr.includes("di tích") ||
      searchStr.includes("lăng") ||
      searchStr.includes("chùa") ||
      searchStr.includes("nhà thờ") ||
      searchStr.includes("thác") ||
      searchStr.includes("động") ||
      searchStr.includes("rừng"));

  if (isCulturalDaytime) {
    return {
      best_time: ["morning", "afternoon"],
      highlights: "Tham quan văn hóa, lịch sử và thắng cảnh ban ngày",
      suitable_for: ["văn hóa", "ngắm cảnh", "chụp ảnh"],
      visit_duration_mins: 90,
      time_restricted: false,
    };
  }

  // Quán cafe, tiệm bánh, đồ uống
  const isCafe =
    tags.includes("cafe") ||
    tags.includes("coffee") ||
    tags.includes("bakery") ||
    searchStr.includes("cà phê") ||
    searchStr.includes("tiệm bánh");

  if (isCafe) {
    return {
      best_time: ["morning", "afternoon", "evening"],
      highlights: "Thư giãn, thưởng thức đồ uống và trò chuyện",
      suitable_for: ["chill", "trò chuyện", "check-in"],
      visit_duration_mins: 60,
      time_restricted: false,
    };
  }

  // Mặc định an toàn cho các quán ăn (Lunch & Dinner)
  if (place.category === "RESTAURANT") {
    return {
      best_time: ["afternoon", "evening"],
      highlights: "Thưởng thức ẩm thực địa phương",
      suitable_for: ["ẩm thực", "gia đình", "bạn bè"],
      visit_duration_mins: 60,
      time_restricted: false,
    };
  }

  // Mặc định chung cho điểm tham quan còn lại
  return {
    best_time: ["morning", "afternoon"],
    highlights: "Tham quan và khám phá điểm đến",
    suitable_for: ["du lịch", "khám phá"],
    visit_duration_mins: 90,
    time_restricted: false,
  };
}

/**
 * Định dạng một Candidate kèm thông tin đặc trưng để đưa vào Prompt của Planner
 */
export function formatCandidateWithFeatures(
  place: Place,
  isMustVisit: boolean = false,
  isMealMatch: boolean = false,
  alias?: string
): string {
  const feat = inferPlaceFeatures(place);
  const stars = isMustVisit ? " ⭐⭐(BẮT BUỘC)" : isMealMatch ? " ⭐" : "";
  
  const timeLabels = feat.best_time
    .map((t) => (t === "morning" ? "Sáng" : t === "afternoon" ? "Chiều" : "Tối"))
    .join("/");

  // Lọc bỏ các tag chung chung, giữ tối đa 3 tag nhận diện đặc trưng
  const GENERIC_TAGS = new Set([
    "point_of_interest",
    "establishment",
    "tourist_attraction",
    "vietnam",
    "vietnamese",
    "food",
    "place_of_worship",
  ]);
  const cleanTags = (place.tags || [])
    .filter((t) => !GENERIC_TAGS.has(t.toLowerCase()))
    .slice(0, 3)
    .join(",");

  const tagPart = cleanTags ? ` [${cleanTags}]` : "";
  const idLabel = alias ? `[${alias}]` : place.id;

  return `    ${idLabel} "${place.name}"${tagPart} | Giờ: [${timeLabels}]${stars}`;
}
