import type { PlannerResult } from "./types";

/**
 * Mock dữ liệu kết quả — cùng shape với response thật của
 * `POST /api/planner/generate` (xem backend/src/controllers/plannerController.ts).
 *
 * Khi bật backend, chỉ cần thay phần fetch ở trang chủ; các component
 * render theo kiểu này không phải sửa.
 */
export const MOCK_PLANNER_RESULT: PlannerResult = {
  title: "Khám phá Đà Nẵng — Hội An trong 3 ngày",
  explanation:
    "Với 3 ngày 2 đêm tại Đà Nẵng cho 2 người và ngân sách 5 triệu, hệ thống ưu tiên ẩm thực địa phương cùng các điểm tham quan miễn phí hoặc giá rẻ để tối ưu chi phí, đồng thời gom cụm theo địa lý nhằm giảm thời gian di chuyển.",
  intent: {
    city: "Đà Nẵng",
    days: 3,
    people: 2,
    budget: "medium",
    interests: ["ẩm thực", "biển", "check-in", "văn hoá"],
    mealPreferences: {
      breakfast: [],
      lunch: ["mì quảng", "bánh tráng cuốn thịt heo"],
      dinner: ["hải sản"],
      general: ["cafe", "ăn vặt"],
    },
    vibe: "nghiêng về ẩm thực đường phố và cảnh biển",
  },
  pool: {
    hotels: 12,
    mainDining: 28,
    cafeAndSnacks: 19,
    attractions: 34,
  },
  budgetSummary: {
    totalBudgetVnd: 5_000_000,
    estimatedTotalCostVnd: 4_200_000,
    isOverBudget: false,
    overBudgetByVnd: 0,
  },
  stats: {
    plannerTotal: 42,
    plannerValid: 34,
    plannerHallucinated: 3,
    plannerDuplicate: 2,
    plannerSemanticHard: 3,
    criticCaught: 5,
    llmFilled: 30,
    backendFilled: 4,
    skippedSlots: 1,
    hallucinations: 3,
    hardCaught: 3,
    plannerSelectionRate: 0.81,
  },
  unmetRequirements: ['Yêu cầu món "bún chả cá" (Sáng): Không có trong database.'],
  validationErrors: [],
  days: [
    {
      dayIndex: 1,
      theme: "Đến Đà Nẵng & khám phá biển Mỹ Khê",
      estimatedCostVnd: 1_150_000,
      items: [
        {
          id: "d1-1",
          time: "09:00",
          title: "Sân bay Đà Nẵng → khách sạn",
          description:
            "Đón taxi về khách sạn ven biển Mỹ Khê, cất hành lý và nghỉ ngắn.",
          type: "TRANSPORT",
          costVnd: 150_000,
          latitude: 16.0538,
          longitude: 108.1994,
        },
        {
          id: "d1-2",
          time: "11:30",
          title: "Mì Quảng Bà Mua",
          description: "Ăn trưa đặc sản Mì Quảng ếch / tôm thịt.",
          type: "RESTAURANT",
          costVnd: 100_000,
          latitude: 16.0505,
          longitude: 108.2186,
        },
        {
          id: "d1-3",
          time: "15:00",
          title: "Bán đảo Sơn Trà & Chùa Linh Ứng",
          description:
            "Thuê xe máy tham quan Chùa Linh Ứng, ngắm toàn cảnh thành phố từ độ cao 69m.",
          type: "ATTRACTION",
          costVnd: 150_000,
          latitude: 16.1001,
          longitude: 108.2778,
        },
        {
          id: "d1-4",
          time: "18:30",
          title: "Hải sản Năm Đảnh",
          description: "Ăn tối hải sản bình dân gần biển.",
          type: "RESTAURANT",
          costVnd: 750_000,
          latitude: 16.0963,
          longitude: 108.2415,
        },
      ],
    },
    {
      dayIndex: 2,
      theme: "Hội An cổ kính",
      estimatedCostVnd: 1_800_000,
      items: [
        {
          id: "d2-1",
          time: "07:30",
          title: "Bún chả cá Bà Phiến",
          description: "Ăn sáng nhẹ nhàng trước khi lên đường.",
          type: "RESTAURANT",
          costVnd: 80_000,
          latitude: 16.0645,
          longitude: 108.2208,
        },
        {
          id: "d2-2",
          time: "14:00",
          title: "Phố cổ Hội An",
          description:
            "Di chuyển vào Hội An, dạo phố cổ, tham quan chùa Cầu và thưởng thức nước Mót.",
          type: "ATTRACTION",
          costVnd: 500_000,
          latitude: 15.8801,
          longitude: 108.3273,
        },
        {
          id: "d2-3",
          time: "19:00",
          title: "Cơm gà Bà Buội",
          description: "Thưởng thức cơm gà đặc sản Hội An.",
          type: "RESTAURANT",
          costVnd: 220_000,
          latitude: 15.8789,
          longitude: 108.3312,
        },
        {
          id: "d2-4",
          time: "20:30",
          title: "Chợ đêm & thuyền thả hoa đăng",
          description: "Đi thuyền trên sông Hoài, thả hoa đăng cầu may.",
          type: "ACTIVITY",
          costVnd: 1_000_000,
          latitude: 15.8765,
          longitude: 108.3256,
        },
      ],
    },
    {
      dayIndex: 3,
      theme: "Biển sớm & mua sắm",
      estimatedCostVnd: 1_250_000,
      items: [
        {
          id: "d3-1",
          time: "06:00",
          title: "Bãi biển Mỹ Khê",
          description: "Tắm biển sớm, ngắm bình minh trên biển.",
          type: "ATTRACTION",
          costVnd: 0,
          latitude: 16.0601,
          longitude: 108.2464,
        },
        {
          id: "d3-2",
          time: "09:30",
          title: "Chợ Cồn",
          description:
            "Mua sắm đặc sản làm quà (chả bò, mực rim) và ăn vặt tại chỗ.",
          type: "ATTRACTION",
          costVnd: 1_000_000,
          latitude: 16.0694,
          longitude: 108.2162,
        },
        {
          id: "d3-3",
          time: "12:00",
          title: "Bánh tráng cuốn thịt heo Quán Trần",
          description: "Ăn trưa trước khi ra sân bay.",
          type: "RESTAURANT",
          costVnd: 200_000,
          latitude: 16.0648,
          longitude: 108.2182,
        },
      ],
    },
  ],
};

/** Gợi ý nhập nhanh cho ô textarea trên trang chủ theo các kịch bản du lịch thực tế. */
export const EXAMPLE_PROMPTS = [
  "Đà Lạt 3 ngày 2 đêm, 2 người, ngân sách 5 triệu, thích cà phê chill ngắm đồi thông, săn mây Cầu Đất và ăn lẩu gà lá é",
  "Phú Quốc 4 ngày 3 đêm, 2 người, ngân sách 8 củ, thích lặn ngắm san hô Bãi Sao, hoàng hôn Grand World và ăn hải sản Hàm Ninh",
  "Đà Nẵng 3 ngày 2 đêm, gia đình 4 người, nhịp độ thong thả, tắm biển Mỹ Khê, ăn bánh tráng cuốn thịt heo, ngân sách 10 triệu",
  "Hà Nội 2 ngày 1 đêm, 2 người thích food tour phố cổ, phở Bát Đàn, cà phê trứng, dạo Hồ Gươm, không đi bar, ngân sách 3.5tr",
  "Sa Pa 3 ngày 2 đêm, 2 người thích săn mây Ô Quy Hồ, check-in bản Cát Cát, ăn lẩu cá hồi, ngân sách 4 triệu",
  "Ninh Bình 2 ngày 1 đêm, 2 người thích chèo thuyền Tràng An, leo đỉnh Hang Múa, ăn dê núi đặc sản, ngân sách tiết kiệm",
];

export interface ScenarioPrompt {
  id: string;
  badge: string;
  label: string;
  prompt: string;
}

export const SCENARIO_PROMPTS: ScenarioPrompt[] = [
  {
    id: "chill",
    badge: "☕ Chill & Sống ảo",
    label: "Đà Lạt 3N2Đ",
    prompt: "Đà Lạt 3 ngày 2 đêm, 2 người, ngân sách 5 triệu, thích cà phê chill ngắm đồi thông, săn mây Cầu Đất và ăn lẩu gà lá é",
  },
  {
    id: "beach",
    badge: "🏝️ Biển đảo & Nghỉ dưỡng",
    label: "Phú Quốc 4N3Đ",
    prompt: "Phú Quốc 4 ngày 3 đêm, 2 người, ngân sách 8 củ, thích lặn ngắm san hô Bãi Sao, hoàng hôn Grand World và ăn hải sản Hàm Ninh",
  },
  {
    id: "family",
    badge: "👨‍👩‍👧‍👦 Gia đình thong thả",
    label: "Đà Nẵng 3N2Đ",
    prompt: "Đà Nẵng 3 ngày 2 đêm, gia đình 4 người có người lớn tuổi, nhịp độ thong thả, tắm biển Mỹ Khê, ngắm Cầu Rồng và ăn hải sản, ngân sách 10 triệu",
  },
  {
    id: "foodie",
    badge: "🍜 Food Tour Phố Cổ",
    label: "Hà Nội 2N1Đ",
    prompt: "Hà Nội 2 ngày 1 đêm, 2 người thích food tour ăn vặt phố cổ, phở Bát Đàn, cà phê trứng, dạo Hồ Gươm, không đi bar, ngân sách 3.5tr",
  },
  {
    id: "adventure",
    badge: "🏔️ Phượt & Săn mây",
    label: "Sa Pa 3N2Đ",
    prompt: "Sa Pa 3 ngày 2 đêm, 2 người thích săn mây Ô Quy Hồ, check-in bản Cát Cát, chinh phục Fansipan, ăn lẩu cá hồi, ngân sách 4 triệu",
  },
  {
    id: "heritage",
    badge: "🚣 Di sản thiên nhiên",
    label: "Ninh Bình 2N1Đ",
    prompt: "Ninh Bình 2 ngày 1 đêm, 2 người thích chèo thuyền Tràng An, ngắm toàn cảnh Hang Múa, ăn dê núi cơm cháy, ngân sách 2.5tr",
  },
];

/** Gợi ý từ khóa & đặc sản đặc trưng riêng cho từng thành phố du lịch. */
export const CITY_CONTEXT_TAGS: Record<string, string[]> = {
  "Đà Lạt": [
    "☕ Cà phê view đồi",
    "☁️ Săn mây Cầu Đất",
    "🍲 Lẩu gà lá é",
    "🥩 Lẩu bò Ba Toa",
    "🌸 Vườn hoa Cẩm Tú Cầu",
    "⛺ Cắm trại Tuyền Lâm",
  ],
  "Đà Nẵng": [
    "🏖️ Tắm biển Mỹ Khê",
    "🌉 Cầu Rồng phun lửa",
    "🦀 Hải sản tươi sống",
    "🍲 Mì Quảng",
    "🏰 Bà Nà Hills Cầu Vàng",
    "🌄 Bán đảo Sơn Trà",
  ],
  "Phú Quốc": [
    "🏝️ Lặn ngắm san hô",
    "🌅 Hoàng hôn Bãi Sao",
    "🦐 Hải sản Hàm Ninh",
    "🎡 Grand World không ngủ",
    "🤿 VinWonders",
    "🦑 Chợ đêm Phú Quốc",
  ],
  "Hà Nội": [
    "☕ Cà phê trứng",
    "🍜 Phở truyền thống",
    "🏛️ 36 phố phường",
    "🌅 Chill Hồ Tây",
    "🥖 Bánh mì dân tổ",
    "🏮 Lăng Bác & Văn Miếu",
  ],
  "TP. Hồ Chí Minh": [
    "🚤 Buýt sông Sài Gòn",
    "🏙️ Landmark 81",
    "🍛 Cơm tấm sườn bì chả",
    "☕ Cà phê bệt Nhà Thờ",
    "🛍️ Chợ Bến Thành",
    "🌆 Phố đi bộ Nguyễn Huệ",
  ],
  "Sa Pa": [
    "🏔️ Đỉnh Fansipan",
    "🌾 Bản Cát Cát",
    "☁️ Đèo Ô Quy Hồ",
    "🍲 Lẩu cá hồi cá tầm",
    "☕ Cà phê view Mường Hoa",
    "🍢 Đồ nướng đêm Sa Pa",
  ],
  "Ninh Bình": [
    "🚣 Chèo thuyền Tràng An",
    "🐉 Đỉnh Hang Múa",
    "🌿 Tam Cốc Bích Động",
    "🐐 Thịt dê núi cơm cháy",
    "🏮 Phố cổ Hoa Lư",
    "🛕 Quần thể Chùa Bái Đính",
  ],
  "Quy Nhơn": [
    "🌊 Eo Gió ngắm hoàng hôn",
    "🏝️ Bãi tắm Kỳ Co",
    "🐟 Bánh xèo tôm nhảy",
    "🛕 Tháp Đôi Chăm Pa",
    "🦀 Bún chả cá Quy Nhơn",
    "🏖️ Cù Lao Xanh",
  ],
  "Vũng Tàu": [
    "🏖️ Bãi Sau đón gió",
    "🥞 Bánh khọt Cô Ba",
    "🗼 Ngọn Hải Đăng cổ",
    "✝️ Tượng Chúa Kitô Vua",
    "🦞 Hải sản tươi Gành Hào",
    "🌅 Mũi Nghinh Phong Cổng Trời",
  ],
  "Hạ Long": [
    "⛵ Du thuyền ngắm Vịnh",
    "🦑 Chả mực Bãi Cháy",
    "🏛️ Bảo tàng Quảng Ninh",
    "🎡 Sun World Hạ Long",
    "🏖️ Tắm biển Đảo Ti Tốp",
    "🍲 Bún hải sản cù kỳ",
  ],
  "Cần Thơ": [
    "🚤 Chợ nổi Cái Răng sớm",
    "🌉 Bến Ninh Kiều về đêm",
    "🐟 Cá lóc bay Cồn Sơn",
    "🏛️ Nhà cổ Bình Thủy 150 năm",
    "🍲 Lẩu mắm miền Tây",
    "🥞 Bánh xèo miền Tây khổng lồ",
  ],
  "Nha Trang": [
    "🤿 Lặn ngắm san hô Hòn Mun",
    "🏖️ Bãi biển Trần Phú",
    "🏰 Cáp treo VinWonders Hòn Tre",
    "🛕 Tháp Bà Ponagar nghìn năm",
    "🍜 Bún sứa cá dầm",
    "🦞 Tôm hùm & hải sản bờ kè",
  ],
  "Hội An": [
    "🏮 Đèn lồng đêm phố cổ",
    "🛶 Thả hoa đăng sông Hoài",
    "🥖 Bánh mì Phượng",
    "🍜 Cao lầu & Mì Quảng",
    "🏺 Làng gốm Thanh Hà",
    "☕ Cà phê Faifo tầng thượng",
  ],
  "Huế": [
    "👑 Đại Nội Hoàng Cung triều Nguyễn",
    "🛕 Chùa Thiên Mụ sông Hương",
    "🍜 Bún bò Huế chuẩn vị",
    "⛵ Ca Huế thuyền rồng",
    "👑 Lăng Khải Định & Tự Đức",
    "🥞 Bánh bèo nậm lọc",
  ],
};
