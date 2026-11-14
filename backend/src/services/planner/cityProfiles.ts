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

  "ha_noi": {
    city: "Hà Nội",
    signatureHighlights: [
      "Hồ Hoàn Kiếm & Đền Ngọc Sơn",
      "Văn Miếu - Quốc Tử Giám",
      "Lăng Chủ tịch Hồ Chí Minh & Quảng trường Ba Đình",
      "Phố cổ 36 phố phường & Chợ Đồng Xuân",
      "Nhà tù Hỏa Lò & Hoàng Thành Thăng Long",
      "Hồ Tây & Chùa Trấn Quốc",
    ],
    generalRhythm: {
      morning: {
        bestFor: ["hồ gươm", "lăng bác", "văn miếu", "phở bát đàn", "chùa trấn quốc"],
        note: "Sáng sớm không khí trong lành quanh Hồ Gươm, viếng Lăng Bác (chỉ mở buổi sáng) và thăm Văn Miếu.",
      },
      afternoon: {
        bestFor: ["hoàng thành thăng long", "nhà tù hỏa lò", "cà phê trứng giảng", "dạo 36 phố phường"],
        note: "Buổi chiều thích hợp tham quan các bảo tàng, di tích lịch sử và thưởng thức cà phê trứng phố cổ.",
      },
      evening: {
        bestFor: ["phố đi bộ hồ gươm", "múa rối nước thăng long", "chợ đêm đồng xuân", "phố bia tạ hiện"],
        note: "Buổi tối khám phá ẩm thực đường phố, xem múa rối nước và hòa mình vào không khí phố cổ về đêm.",
      },
    },
    verifiedEvents: [
      {
        placeName: "Lăng Chủ Tịch Hồ Chí Minh",
        event: "Lễ viếng Lăng Bác",
        targetSlot: "morning_activity",
        dayCondition: "daily",
        timeExact: "07:30 - 10:30",
        note: "Chỉ mở cửa buổi sáng các ngày T3, T4, T5, T7, CN (thứ 2 và thứ 6 đóng cửa bảo trì).",
      },
    ],
  },

  "sai_gon": {
    city: "TP. Hồ Chí Minh",
    signatureHighlights: [
      "Dinh Độc Lập",
      "Nhà thờ Đức Bà & Bưu điện Trung tâm Sài Gòn",
      "Chợ Bến Thành",
      "Landmark 81 SkyView",
      "Phố đi bộ Nguyễn Huệ",
      "Bảo tàng Chứng tích Chiến tranh",
    ],
    generalRhythm: {
      morning: {
        bestFor: ["cơm tấm ba ghiền", "dinh độc lập", "nhà thờ đức bà", "bưu điện thành phố"],
        note: "Buổi sáng thời tiết dễ chịu, tham quan cụm di tích lịch sử Quận 1 và thưởng thức cà phê bệt.",
      },
      afternoon: {
        bestFor: ["bảo tàng chứng tích chiến tranh", "chợ bến thành", "saigon waterbus", "landmark 81"],
        note: "Buổi chiều tránh nắng tại bảo tàng, đi buýt sông ngắm hoàng hôn hoặc lên Landmark 81.",
      },
      evening: {
        bestFor: ["phố đi bộ nguyễn huệ", "ẩm thực chợ bến thành", "rooftop bar", "ngắm thành phố lên đèn"],
        note: "Sài Gòn về đêm rực rỡ sôi động tại phố đi bộ Nguyễn Huệ, Bùi Viện và các quầy bar tầng thượng.",
      },
    },
    verifiedEvents: [],
  },

  "phu_quoc": {
    city: "Phú Quốc",
    signatureHighlights: [
      "Bãi Sao & Biển ngọc bích",
      "VinWonders & Thủy Cung Cung Điện Hải Vương",
      "Grand World - Thành phố không ngủ",
      "Cáp treo Hòn Thơm Sun World",
      "Tour cano 4 đảo lặn ngắm san hô",
      "Dinh Cậu & Ngắm hoàng hôn biển Tây",
      "Chợ Đêm Phú Quốc",
    ],
    generalRhythm: {
      morning: {
        bestFor: ["tắm biển bãi sao", "tour cano 4 đảo", "lặn san hô", "cáp treo hòn thơm"],
        note: "Buổi sáng biển êm và nắng trong, thời điểm vàng đi cano lặn ngắm san hô hoặc vui chơi công viên nước.",
      },
      afternoon: {
        bestFor: ["dinh cậu", "suối tranh", "nhà tù phú quốc", "ngắm hoàng hôn sunset sanato"],
        note: "Buổi chiều tham quan các điểm di tích, suối mát và đón hoàng hôn biển tuyệt đẹp lúc 17:00-18:00.",
      },
      evening: {
        bestFor: ["chợ đêm phú quốc", "bún quậy kiến xây", "hải sản ra khơi", "grand world show diễn"],
        note: "Buổi tối thưởng thức bún quậy, hải sản tươi sống tại chợ đêm và xem show diễn Tinh Hoa Việt Nam.",
      },
    },
    verifiedEvents: [
      {
        placeName: "Chợ Đêm Phú Quốc",
        event: "Phố ẩm thực hải sản đêm",
        targetSlot: "evening_activity",
        dayCondition: "daily",
        timeExact: "17:30 - 23:30",
        note: "Chợ đêm bắt đầu mở từ chiều muộn và nhộn nhịp nhất từ 19:00.",
      },
    ],
  },

  "sa_pa": {
    city: "Sa Pa",
    signatureHighlights: [
      "Đỉnh Fansipan - Nóc nhà Đông Dương",
      "Bản Cát Cát & Văn hóa H'Mông",
      "Đèo Ô Quy Hồ & Cổng trời Sa Pa",
      "Thung lũng Mường Hoa & Ruộng bậc thang",
      "Nhà thờ đá Sa Pa & Phố Cầu Mây",
      "Núi Hàm Rồng",
    ],
    generalRhythm: {
      morning: {
        bestFor: ["cáp treo fansipan", "bản cát cát", "núi hàm rồng", "cafe viettrekking săn mây"],
        note: "Sáng sớm trời trong quang mây, thời điểm hoàn hảo chinh phục đỉnh Fansipan hoặc dạo bản Cát Cát.",
      },
      afternoon: {
        bestFor: ["đèo ô quy hồ", "thác bạc", "thác tình yêu", "thung lũng mường hoa"],
        note: "Buổi chiều xuất phát đi đèo Ô Quy Hồ đón hoàng hôn biển mây hoặc trekking bản làng Tả Van.",
      },
      evening: {
        bestFor: ["lẩu cá hồi cá tầm", "thắng cố a quỳnh", "đồ nướng phố cổ", "chợ đêm sa pa"],
        note: "Nhiệt độ vùng cao hạ thấp về đêm, lý tưởng ăn lẩu nóng, thịt nướng than củi và dạo quanh nhà thờ đá.",
      },
    },
    verifiedEvents: [],
  },

  "ninh_binh": {
    city: "Ninh Bình",
    signatureHighlights: [
      "Quần thể danh thắng Tràng An",
      "Hang Múa & Đỉnh Ngọa Long",
      "Tam Cốc - Bích Động",
      "Chùa Bái Đính",
      "Cố đô Hoa Lư",
      "Đầm Vân Long",
    ],
    generalRhythm: {
      morning: {
        bestFor: ["đi đò tràng an", "tam cốc sông ngô đồng", "chèo kayak"],
        note: "Sáng sớm thời tiết mát mẻ, nước trong vắt, đi thuyền đò ngắm hang động lúc vắng khách nhất.",
      },
      afternoon: {
        bestFor: ["hang múa", "chùa bái đính", "cố đô hoa lư", "đầm vân long"],
        note: "Leo Hang Múa đón hoàng hôn buông xuống thung lũng Tam Cốc hoặc viếng Chùa Bái Đính uy nghiêm.",
      },
      evening: {
        bestFor: ["thịt dê núi chính thư", "cơm cháy ninh bình", "phố cổ hoa lư về đêm"],
        note: "Thưởng thức đặc sản thịt dê cơm cháy và dạo phố cổ Hoa Lư ngắm đèn lồng lung linh soi bóng hồ Kỳ Lân.",
      },
    },
    verifiedEvents: [],
  },

  "quy_nhon": {
    city: "Quy Nhơn",
    signatureHighlights: [
      "Eo Gió & Cung đường ven biển",
      "Bãi tắm Kỳ Co (Maldives Việt Nam)",
      "Ghềnh Ráng Tiên Sa & Mộ Hàn Mặc Tử",
      "Tháp Đôi Chăm Pa",
      "Chùa Ông Núi & Tượng Phật ngồi khổng lồ",
      "Hòn Khô & Cầu gỗ xuyên biển",
    ],
    generalRhythm: {
      morning: {
        bestFor: ["eo gió bình minh", "tour cano kỳ co", "lặn ngắm san hô bãi dứa", "hòn khô"],
        note: "Buổi sáng biển êm, sóng lặng, thời điểm đẹp nhất đi cano sang Kỳ Co và đón bình minh tại Eo Gió.",
      },
      afternoon: {
        bestFor: ["ghềnh ráng tiên sa", "tháp đôi chăm pa", "chùa ông núi", "trượt cát phương mai"],
        note: "Tham quan các di tích văn hóa lịch sử, viếng tượng Phật khổng lồ và trượt cát đón chiều tà.",
      },
      evening: {
        bestFor: ["hải sản bờ kè xuân diệu", "bánh xèo tôm nhảy gia vỹ", "surf bar bãi cát", "chợ đêm quy nhơn"],
        note: "Ăn hải sản tươi sống và thưởng thức cocktail nghe sóng biển vỗ rì rào tại Surf Bar ven biển.",
      },
    },
    verifiedEvents: [],
  },

  "vung_tau": {
    city: "Vũng Tàu",
    signatureHighlights: [
      "Tượng Chúa Kitô Vua (Núi Nhỏ)",
      "Ngọn Hải Đăng Cổ Vũng Tàu",
      "Mũi Nghinh Phong & Cổng Trời",
      "Bãi Sau (Bãi Thùy Vân)",
      "Bạch Dinh (Villa Blanche)",
      "Cáp treo Hồ Mây Park",
    ],
    generalRhythm: {
      morning: {
        bestFor: ["leo tượng chúa kito", "hải đăng vũng tàu", "tắm biển bãi sau", "bánh khọt cô ba"],
        note: "Sáng sớm mát mẻ lý tưởng leo bậc thang Núi Nhỏ viếng tượng Chúa Kitô và ăn bánh khọt nóng giòn.",
      },
      afternoon: {
        bestFor: ["bạch dinh", "mũi nghinh phong", "hồ mây park", "ngắm hoàng hôn bãi trước"],
        note: "Tham quan Bạch Dinh rợp bóng hoa sứ, check-in Cổng Trời và ngắm hoàng hôn đỏ rực tại Bãi Trước.",
      },
      evening: {
        bestFor: ["hải sản gành hào", "quán ốc tự nhiên", "chợ đêm thắng tam", "dạo đường hạ long"],
        note: "Thưởng thức hải sản Gành Hào ven sóng biển, ăn ốc đêm và dạo phố biển hóng gió mát lành.",
      },
    },
    verifiedEvents: [],
  },

  "ha_long": {
    city: "Hạ Long",
    signatureHighlights: [
      "Vịnh Hạ Long & Du thuyền di sản",
      "Bảo tàng Quảng Ninh",
      "Đảo Ti Tốp & Hang Sửng Sốt",
      "Sun World Hạ Long Complex (Cáp treo Nữ Hoàng)",
      "Bãi biển Bãi Cháy",
      "Cầu Bãi Cháy về đêm",
    ],
    generalRhythm: {
      morning: {
        bestFor: ["du thuyền vịnh hạ long", "hang sửng sốt", "đảo ti tốp", "chèo kayak"],
        note: "Khởi hành du thuyền ngắm kỳ quan vịnh biển sớm mai, leo đỉnh Ti Tốp ngắm toàn cảnh 360 độ.",
      },
      afternoon: {
        bestFor: ["bảo tàng quảng ninh", "bãi biển bãi cháy", "sun world hạ long", "chả mực thoan"],
        note: "Khám phá khối kiến trúc đen Bảo tàng Quảng Ninh hoặc đi Cáp treo Nữ Hoàng vượt biển sang ngọn đồi Ba Đèo.",
      },
      evening: {
        bestFor: ["nhà hàng cua vàng bãi cháy", "vòng quay mặt trời sun wheel", "chợ đêm hạ long", "phố cổ bãi cháy"],
        note: "Ăn lẩu cua vàng nồi đất, ngắm vịnh Hạ Long lung linh từ Vòng quay Mặt Trời trên cao.",
      },
    },
    verifiedEvents: [],
  },

  "can_tho": {
    city: "Cần Thơ",
    signatureHighlights: [
      "Chợ Nổi Cái Răng",
      "Bến Ninh Kiều & Cầu Tình Yêu",
      "Nhà Cổ Bình Thủy",
      "Làng du lịch Cồn Sơn & Cá lóc bay",
      "Thiền Viện Trúc Lâm Phương Nam",
      "Làng du lịch Mỹ Khánh",
    ],
    generalRhythm: {
      morning: {
        bestFor: ["chợ nổi cái răng", "hủ tiếu lắc bến ninh kiều", "lò hủ tiếu chín của"],
        note: "Bắt buộc dậy sớm từ 05:30 đi thuyền đón bình minh và khám phá chợ nổi Cái Răng lúc sung sức nhất.",
      },
      afternoon: {
        bestFor: ["nhà cổ bình thủy", "cồn sơn làm bánh dân gian", "vườn trái cây miệt vườn"],
        note: "Qua Cồn Sơn xem cá lóc bay, thưởng thức trái cây chín cây và thăm ngôi nhà cổ kiến trúc Pháp - Việt.",
      },
      evening: {
        bestFor: ["du thuyền cần thơ ăn tối", "cầu đi bộ ninh kiều", "nem nướng thanh vân", "chợ đêm ninh kiều"],
        note: "Ăn tối trên du thuyền ngắm sông Hậu nghe đờn ca tài tử và dạo phố đi bộ Bến Ninh Kiều gió mát.",
      },
    },
    verifiedEvents: [
      {
        placeName: "Chợ Nổi Cái Răng",
        event: "Chợ nổi thương hồ họp buổi sớm",
        targetSlot: "morning_activity",
        dayCondition: "daily",
        timeExact: "05:00 - 08:30",
        note: "Chợ nổi chỉ họp buổi sáng sớm và tan dần sau 08:30, tuyệt đối không xếp vào buổi chiều hoặc tối.",
      },
    ],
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
  if (norm.includes("phu quoc")) return "phu_quoc";
  if (norm.includes("sa pa") || norm.includes("sapa")) return "sa_pa";
  if (norm.includes("ninh binh")) return "ninh_binh";
  if (norm.includes("quy nhon")) return "quy_nhon";
  if (norm.includes("vung tau")) return "vung_tau";
  if (norm.includes("ha long") || norm.includes("quang ninh")) return "ha_long";
  if (norm.includes("can tho")) return "can_tho";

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
