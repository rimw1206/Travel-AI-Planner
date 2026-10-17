/**
 * City Profiles — Grounded City Rhythms & Verified Facts
 * 
 * Lưu trữ tri thức chuẩn hóa về nhịp sinh hoạt du lịch theo khung giờ
 * và các sự kiện thực tế có căn cứ kiểm chứng (verified facts).
 * Tuyệt đối không chứa thông tin suy đoán.
 */

export interface TimeSlotRecommendation {
  bestFor: string[];
  avoid?: string[];
  note: string;
}

export interface VerifiedEvent {
  placeName: string;
  event: string;
  targetSlot: "morning_activity" | "afternoon_activity" | "evening_activity";
  dayCondition?: "weekend_only" | "daily";
  timeExact?: string;
  note: string;
}

export interface CityProfile {
  city: string;
  signatureHighlights: string[];
  generalRhythm: {
    morning: TimeSlotRecommendation;
    afternoon: TimeSlotRecommendation;
    evening: TimeSlotRecommendation;
  };
  verifiedEvents: VerifiedEvent[];
}

export const CITY_PROFILES: Record<string, CityProfile> = {
  "da_nang": {
    city: "Đà Nẵng",
    signatureHighlights: [
      "Cầu Rồng & Các cây cầu ven sông Hàn",
      "Bãi Biển Mỹ Khê",
      "Bán đảo Sơn Trà & Chùa Linh Ứng",
      "Khu du lịch Bà Nà Hills",
      "Bảo tàng Điêu khắc Chăm",
      "Chợ Hàn & Chợ Cồn",
      "Chợ đêm Sơn Trà & Helio",
    ],
    generalRhythm: {
      morning: {
        bestFor: ["biển", "thiên nhiên", "ngoài trời", "chùa", "bà nà hills"],
        note: "Buổi sáng thời tiết mát mẻ: tắm biển Mỹ Khê, đi Bán đảo Sơn Trà hoặc xuất phát sớm lên Bà Nà Hills (cần 5-6 tiếng).",
      },
      afternoon: {
        bestFor: ["bảo tàng", "di tích trong nhà", "chợ đặc sản", "cafe"],
        note: "Đầu giờ chiều nắng gắt, ưu tiên các điểm trong nhà (Bảo tàng Chăm, Chợ Hàn) hoặc tour Bà Nà tiếp tục đến chiều mát.",
      },
      evening: {
        bestFor: ["chợ đêm", "ngắm cầu ven sông hàn", "cầu rồng", "hải sản", "du thuyền"],
        note: "Buổi tối là thời điểm vàng ngắm cảnh sông Hàn, dạo chợ đêm Sơn Trà/Helio, và xem Cầu Rồng.",
      },
    },
    verifiedEvents: [
      {
        placeName: "Cầu Rồng",
        event: "Phun lửa và phun nước",
        targetSlot: "evening_activity",
        dayCondition: "weekend_only",
        timeExact: "21:00",
        note: "Chỉ diễn ra lúc 21:00 Thứ Bảy & Chủ Nhật hàng tuần. Các tối khác vẫn là điểm ngắm cảnh & check-in đêm nổi bật.",
      },
      {
        placeName: "Chợ Đêm Sơn Trà",
        event: "Chợ đêm & Ẩm thực đường phố",
        targetSlot: "evening_activity",
        dayCondition: "daily",
        timeExact: "18:00 - 23:00",
        note: "Chợ chỉ bắt đầu hoạt động nhộn nhịp từ sau 18:00 hàng ngày.",
      },
    ],
  },

  "da_lat": {
    city: "Đà Lạt",
    signatureHighlights: [
      "Đồi chè Cầu Đất (Săn mây)",
      "Hồ Xuân Hương & Quảng Trường Lâm Viên",
      "Chợ Đêm Đà Lạt",
      "Ga Đà Lạt & Dinh Bảo Đại",
      "Thiền Viện Trúc Lâm & Hồ Tuyền Lâm",
      "Thác Datanla",
    ],
    generalRhythm: {
      morning: {
        bestFor: ["săn mây", "cafe đồi thung lũng", "vườn hoa", "nông trại", "hồ"],
        note: "Sáng sớm có sương mù đẹp: săn mây đồi chè Cầu Đất (05:00-07:30) hoặc dạo Hồ Xuân Hương, cafe ngắm đồi thông.",
      },
      afternoon: {
        bestFor: ["dinh bảo đại", "ga đà lạt", "chùa ve chai", "thác datanla"],
        note: "Tham quan các công trình kiến trúc, văn hóa di tích và thác nước.",
      },
      evening: {
        bestFor: ["chợ đêm đà lạt", "lẩu gà lá é", "lẩu bò", "sữa đậu nành nóng", "acoustic"],
        avoid: ["đường đèo xa", "rừng thông vắng"],
        note: "Nhiệt độ xuống thấp, ưu tiên dạo Chợ Đêm, ăn lẩu nướng và thưởng thức cafe ấm cúng ở khu trung tâm.",
      },
    },
    verifiedEvents: [
      {
        placeName: "Chợ Đêm Đà Lạt",
        event: "Phố đi bộ & Ẩm thực đêm",
        targetSlot: "evening_activity",
        dayCondition: "daily",
        timeExact: "17:30 - 23:00",
        note: "Khu chợ đêm chỉ nhộn nhịp từ 18:00, không tham quan buổi sáng.",
      },
    ],
  },

  "hoi_an": {
    city: "Hội An",
    signatureHighlights: [
      "Phố Cổ Hội An & Chùa Cầu",
      "Sông Hoài (Đi thuyền thả hoa đăng)",
      "Chợ Đêm Nguyễn Hoàng",
      "Rừng dừa Bảy Mẫu (Thuyền thúng)",
      "Làng gốm Thanh Hà",
    ],
    generalRhythm: {
      morning: {
        bestFor: ["phố cổ vắng người", "chụp ảnh check-in", "cafe", "chùa cầu"],
        note: "Phố cổ sáng sớm yên bình, ít du khách, thời tiết dịu mát nhất trong ngày.",
      },
      afternoon: {
        bestFor: ["rừng dừa bảy mẫu", "làng nghề", "biển an bàng"],
        note: "Trải nghiệm thuyền thúng rừng dừa hoặc tắm biển An Bàng vào buổi chiều.",
      },
      evening: {
        bestFor: ["phố cổ lên đèn lồng", "thả hoa đăng sông hoài", "chợ đêm", "show ký ức hội an"],
        note: "Thời điểm phố cổ đẹp nhất với hàng nghìn lồng đèn thắp sáng và du thuyền hoa đăng.",
      },
    },
    verifiedEvents: [],
  },

  "hue": {
    city: "Huế",
    signatureHighlights: [
      "Đại Nội Huế (Hoàng Thành)",
      "Lăng Khải Định, Lăng Tự Đức, Lăng Minh Mạng",
      "Chùa Thiên Mụ & Sông Hương",
      "Chợ Đông Ba",
    ],
    generalRhythm: {
      morning: {
        bestFor: ["đại nội", "hoàng thành", "chùa thiên mụ"],
        note: "Tham quan Đại Nội vào buổi sáng để đi bộ thoải mái trước khi nắng trưa.",
      },
      afternoon: {
        bestFor: ["lăng tẩm", "làng hương thủy xuân", "chợ đông ba"],
        note: "Thăm các lăng tẩm thơ mộng hoặc ghé chợ Đông Ba mua đặc sản.",
      },
      evening: {
        bestFor: ["ca huế trên sông hương", "cầu tràng tiền lên đèn", "phố đi bộ huế"],
        note: "Nghe ca Huế trên thuyền rồng hoặc ngắm Cầu Tràng Tiền đổi màu về đêm.",
      },
    },
    verifiedEvents: [],
  },

  "nha_trang": {
    city: "Nha Trang",
    signatureHighlights: [
      "Bãi Biển Trần Phú",
      "VinWonders Hòn Tre",
      "Tháp Bà Ponagar",
      "Viện Hải dương học",
    ],
    generalRhythm: {
      morning: {
        bestFor: ["tắm biển", "tour 4 đảo", "lặn san hô", "vinwonders"],
        note: "Thời điểm biển êm và nắng trong, lý tưởng cho tour đảo hoặc xuất phát đi VinWonders.",
      },
      afternoon: {
        bestFor: ["tháp bà ponagar", "tắm bùn khoáng", "viện hải dương học"],
        note: "Tham quan di tích văn hóa Chăm hoặc thư giãn tắm bùn khoáng phục hồi sức khỏe.",
      },
      evening: {
        bestFor: ["chợ đêm nha trang", "hải sản bờ kè tháp bà", "quảng trường 2/4"],
        note: "Thưởng thức hải sản tươi sống và dạo phố biển đêm mát mẻ.",
      },
    },
    verifiedEvents: [],
  },
};

/**
 * Chuẩn hóa tên thành phố để tra cứu CityProfile
 */
export function normalizeCityKey(cityName: string): string {
  const norm = (cityName || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();

  if (norm.includes("da nang")) return "da_nang";
  if (norm.includes("da lat")) return "da_lat";
  if (norm.includes("hoi an")) return "hoi_an";
  if (norm.includes("hue")) return "hue";
  if (norm.includes("nha trang")) return "nha_trang";
  if (norm.includes("ha noi")) return "ha_noi";
  if (norm.includes("sai gon") || norm.includes("ho chi minh") || norm.includes("hcm")) return "sai_gon";

  return norm;
}

/**
 * Lấy CityProfile tương ứng
 */
export function getCityProfile(cityName: string): CityProfile | null {
  const key = normalizeCityKey(cityName);
  return CITY_PROFILES[key] || null;
}

/**
 * Định dạng tóm tắt City Rhythm cho prompt của Planner Agent
 */
export function formatCityRhythmForPrompt(cityName: string): string {
  const profile = getCityProfile(cityName);
  if (!profile) return "";

  const lines: string[] = [
    `═══ NHỊP ĐIỆU ĐẶC TRƯNG & THỜI ĐIỂM VÀNG (${profile.city}) ═══`,
    `- Sáng: ${profile.generalRhythm.morning.note}`,
    `- Trưa/Chiều: ${profile.generalRhythm.afternoon.note}`,
    `- Tối: ${profile.generalRhythm.evening.note}`,
  ];

  if (profile.verifiedEvents.length > 0) {
    lines.push(`LƯU Ý THỰC TẾ ĐÃ XÁC MINH:`);
    for (const ev of profile.verifiedEvents) {
      lines.push(`  * ${ev.placeName}: ${ev.note}`);
    }
  }

  return lines.join("\n");
}
