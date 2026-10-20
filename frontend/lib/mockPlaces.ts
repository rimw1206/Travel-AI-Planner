import type { Place, PlaceReview, CommunityPost } from "./types";

/**
 * Hằng số + dữ liệu mẫu cho nhóm Khám phá & Cộng đồng.
 *
 * Các trang công khai đã đọc API thật (`GET /api/destinations`, xem
 * backend/src/controllers/placeController.ts). File này cung cấp:
 *  - `CITIES` / `CATEGORIES`: danh sách chọn cố định cho bộ lọc và form.
 *  - `MOCK_PLACES` / `mockPlacesPage()`: dữ liệu mẫu đồng bộ với database khi offline hoặc fallback.
 *  - `MOCK_REVIEWS` & `MOCK_POSTS`: dữ liệu tham chiếu cộng đồng.
 */

export const MOCK_PLACES: Place[] = [
  // ==========================================
  // ĐÀ LẠT
  // ==========================================
  {
    id: "pl-dl-01",
    slug: "quang-truong-lam-vien-da-lat",
    name: "Quảng trường Lâm Viên",
    category: "ATTRACTION",
    city: "Đà Lạt",
    address: "Đường Trần Quốc Toản, Phường 10, TP. Đà Lạt",
    latitude: 11.9366,
    longitude: 108.4447,
    priceLevel: 1,
    avgPriceVnd: 0,
    description: "Biểu tượng nổi tiếng của Đà Lạt với hai công trình nụ hoa Atiso khổng lồ bằng kính màu và bông hoa dã quỳ uốn lượn hướng ra hồ Xuân Hương lộng gió.",
    images: [
      { url: "https://images.unsplash.com/photo-1579783900882-c0d3dad7b119?w=1200&auto=format&fit=crop&q=80", caption: "Biểu tượng nụ hoa Atiso tại quảng trường Lâm Viên" },
      { url: "https://images.unsplash.com/photo-1528127269322-539801943592?w=1200&auto=format&fit=crop&q=80", caption: "Khung cảnh nhìn ra hồ Xuân Hương mát mẻ" }
    ],
    openingHours: "Mở cả ngày",
    tags: ["biểu tượng", "check-in", "miễn phí", "trung tâm", "hồ xuân hương"],
    rating: 4.8,
    reviewCount: 512,
    popularity: 98,
    priceSource: "MANUAL",
    createdAt: "2026-08-12T02:15:00.000Z",
  },
  {
    id: "pl-dl-02",
    slug: "ga-da-lat-da-lat",
    name: "Ga Đà Lạt",
    category: "ATTRACTION",
    city: "Đà Lạt",
    address: "Số 1 Quang Trung, Phường 9, TP. Đà Lạt",
    latitude: 11.9419,
    longitude: 108.4552,
    priceLevel: 1,
    avgPriceVnd: 50000,
    description: "Nhà ga cổ nhất Đông Dương mang phong cách kiến trúc Art Deco kết hợp nhà rông Tây Nguyên độc đáo, lưu giữ đầu tàu hơi nước cổ kính và tuyến tàu cổ đi Trại Mát.",
    images: [
      { url: "https://images.unsplash.com/photo-1544644181-1484b3fdfc62?w=1200&auto=format&fit=crop&q=80", caption: "Kiến trúc cổ kính của nhà ga Đà Lạt" }
    ],
    openingHours: "07:30 - 17:00",
    tags: ["lịch sử", "kiến trúc pháp", "chụp ảnh", "cổ kính"],
    rating: 4.5,
    reviewCount: 384,
    popularity: 91,
    priceSource: "MANUAL",
    createdAt: "2026-08-12T02:15:00.000Z",
  },
  {
    id: "pl-dl-03",
    slug: "lau-ga-la-e-tao-ngo-da-lat",
    name: "Lẩu Gà Lá É Tao Ngộ",
    category: "RESTAURANT",
    city: "Đà Lạt",
    address: "Số 5 Đường 3 Tháng 4, Phường 3, TP. Đà Lạt",
    latitude: 11.9324,
    longitude: 108.4411,
    priceLevel: 2,
    avgPriceVnd: 250000,
    description: "Món lẩu đặc sản trứ danh xứ sương mù với thịt gà đồi săn chắc, nước dùng thơm cay ấm nồng kết hợp cùng vị the mát độc đáo của lá é rừng Tây Nguyên.",
    images: [
      { url: "https://images.unsplash.com/photo-1540420773420-3366772f4999?w=1200&auto=format&fit=crop&q=80", caption: "Nồi lẩu gà lá é sôi sùng sục giữa đêm lạnh Đà Lạt" }
    ],
    openingHours: "08:00 - 22:00",
    tags: ["đặc sản", "lẩu gà lá é", "ấm cúng", "bình dân"],
    rating: 4.7,
    reviewCount: 430,
    popularity: 95,
    priceSource: "MANUAL",
    createdAt: "2026-08-12T02:15:00.000Z",
  },
  {
    id: "pl-dl-04",
    slug: "tiem-ca-phe-tui-mo-to-da-lat",
    name: "Tiệm Cà Phê Túi Mơ To",
    category: "RESTAURANT",
    city: "Đà Lạt",
    address: "Hẻm 31 Sào Nam, Phường 11, TP. Đà Lạt",
    latitude: 11.9542,
    longitude: 108.4721,
    priceLevel: 2,
    avgPriceVnd: 75000,
    description: "Quán cà phê nhà gỗ lãng mạn ngập tràn hoa cúc họa mi trắng muốt, sở hữu tầm nhìn ôm trọn thung lũng nhà lồng lung linh ánh đèn vàng khi màn đêm buông xuống.",
    images: [
      { url: "https://images.unsplash.com/photo-1509042239860-f550ce710b93?w=1200&auto=format&fit=crop&q=80", caption: "Không gian thơ mộng giữa vườn cúc họa mi" }
    ],
    openingHours: "07:00 - 21:30",
    tags: ["cà phê", "view thung lũng", "cúc họa mi", "sống ảo", "lãng mạn"],
    rating: 4.8,
    reviewCount: 615,
    popularity: 96,
    priceSource: "MANUAL",
    createdAt: "2026-08-12T02:15:00.000Z",
  },
  {
    id: "pl-dl-05",
    slug: "khach-san-colline-da-lat-da-lat",
    name: "Khách Sạn Colline Đà Lạt",
    category: "HOTEL",
    city: "Đà Lạt",
    address: "Số 10 Phan Bội Châu, Phường 2, TP. Đà Lạt",
    latitude: 11.9422,
    longitude: 108.4385,
    priceLevel: 3,
    avgPriceVnd: 1350000,
    description: "Khách sạn phong cách đương đại tọa lạc ngay khu phức hợp Đà Lạt Center, chỉ cách chợ đêm Đà Lạt 3 phút đi bộ, tiện nghi sang trọng và phòng nghỉ tầm nhìn phố đẹp.",
    images: [
      { url: "https://images.unsplash.com/photo-1571003123894-1f0594d2b5d9?w=1200&auto=format&fit=crop&q=80", caption: "Kiến trúc hiện đại tại mặt tiền Colline Hotel" }
    ],
    openingHours: "Mở cả ngày",
    tags: ["khách sạn 4 sao", "trung tâm", "gần chợ đêm", "hiện đại"],
    rating: 4.6,
    reviewCount: 285,
    popularity: 89,
    priceSource: "MANUAL",
    createdAt: "2026-08-12T02:15:00.000Z",
  },
  {
    id: "pl-dl-06",
    slug: "truot-mang-alpine-coaster-thac-datanla-da-lat",
    name: "Trượt Máng Alpine Coaster Thác Datanla",
    category: "ACTIVITY",
    city: "Đà Lạt",
    address: "Đèo Prenn, Quốc lộ 20, Phường 3, TP. Đà Lạt",
    latitude: 11.9042,
    longitude: 108.4485,
    priceLevel: 2,
    avgPriceVnd: 180000,
    description: "Trải nghiệm đường trượt máng dài nhất Đông Nam Á uốn lượn xuyên qua rừng thông nguyên sinh bạt ngàn đến chân ngọn thác Datanla hùng vĩ đầy phấn khích.",
    images: [
      { url: "https://images.unsplash.com/photo-1518684079-3c830dcef090?w=1200&auto=format&fit=crop&q=80", caption: "Máng trượt mạo hiểm xuyên rừng thông xanh ngát" }
    ],
    openingHours: "07:30 - 17:00",
    tags: ["cảm giác mạnh", "thác datanla", "máng trượt", "phiêu lưu", "gia đình"],
    rating: 4.7,
    reviewCount: 520,
    popularity: 94,
    priceSource: "MANUAL",
    createdAt: "2026-08-12T02:15:00.000Z",
  },

  // ==========================================
  // ĐÀ NẴNG
  // ==========================================
  {
    id: "pl-dn-01",
    slug: "cau-rong-da-nang-da-nang",
    name: "Cầu Rồng Đà Nẵng",
    category: "ATTRACTION",
    city: "Đà Nẵng",
    address: "Đường Nguyễn Văn Linh nối dài Võ Văn Kiệt, Hải Châu, Đà Nẵng",
    latitude: 16.0611,
    longitude: 108.2272,
    priceLevel: 1,
    avgPriceVnd: 0,
    description: "Cây cầu hình rồng thép vươn mình ra biển Đông, biểu tượng kiêu hãnh của Đà Nẵng. Vào mỗi 21h tối thứ Bảy và Chủ Nhật, cầu Rồng trình diễn màn phun lửa và phun nước rực rỡ.",
    images: [
      { url: "https://images.unsplash.com/photo-1569154941061-e231b4725ef1?w=1200&auto=format&fit=crop&q=80", caption: "Cầu Rồng rực sáng bên dòng sông Hàn êm ả" }
    ],
    openingHours: "Mở cả ngày",
    tags: ["biểu tượng", "sông hàn", "cầu rồng", "phun lửa", "miễn phí"],
    rating: 4.8,
    reviewCount: 890,
    popularity: 99,
    priceSource: "MANUAL",
    createdAt: "2026-08-12T02:15:00.000Z",
  },
  {
    id: "pl-dn-02",
    slug: "bai-bien-my-khe-da-nang",
    name: "Bãi Biển Mỹ Khê",
    category: "ATTRACTION",
    city: "Đà Nẵng",
    address: "Đường Võ Nguyên Giáp, Phước Mỹ, Sơn Trà, TP. Đà Nẵng",
    latitude: 16.0592,
    longitude: 108.2468,
    priceLevel: 1,
    avgPriceVnd: 0,
    description: "Được tạp chí Forbes vinh danh là một trong những bãi biển quyến rũ nhất hành tinh với bãi cát trắng mịn thoai thoải, làn nước trong xanh biếc và sóng vỗ hiền hòa quanh năm.",
    images: [
      { url: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=1200&auto=format&fit=crop&q=80", caption: "Bãi cát trắng mịn màng và làn nước xanh biếc tại biển Mỹ Khê" }
    ],
    openingHours: "Mở cả ngày",
    tags: ["bãi biển", "tắm biển", "cát trắng", "hoàng hôn", "miễn phí"],
    rating: 4.8,
    reviewCount: 940,
    popularity: 98,
    priceSource: "MANUAL",
    createdAt: "2026-08-12T02:15:00.000Z",
  },
  {
    id: "pl-dn-03",
    slug: "hai-san-nam-danh-da-nang",
    name: "Hải Sản Năm Đảnh",
    category: "RESTAURANT",
    city: "Đà Nẵng",
    address: "K139/H59/38 Trần Quang Khải, Thọ Quang, Sơn Trà, TP. Đà Nẵng",
    latitude: 16.0962,
    longitude: 108.2435,
    priceLevel: 2,
    avgPriceVnd: 180000,
    description: "Quán hải sản trong hẻm nhưng tấp nập du khách nhờ nguồn hải sản ghe câu đánh bắt trong ngày tươi sống, đồng giá hợp lý với các món ốc hương xào bơ tỏi, ghẹ hấp, mực nướng sa tế.",
    images: [
      { url: "https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=1200&auto=format&fit=crop&q=80", caption: "Hải sản tươi sống thơm lừng đậm đà chất biển" }
    ],
    openingHours: "10:00 - 21:00",
    tags: ["hải sản", "tươi sống", "giá bình dân", "ốc hương", "ghẹ hấp"],
    rating: 4.7,
    reviewCount: 710,
    popularity: 97,
    priceSource: "MANUAL",
    createdAt: "2026-08-12T02:15:00.000Z",
  },
  {
    id: "pl-dn-04",
    slug: "khach-san-muong-thanh-luxury-da-nang-da-nang",
    name: "Khách Sạn Mường Thanh Luxury Đà Nẵng",
    category: "HOTEL",
    city: "Đà Nẵng",
    address: "270 Võ Nguyên Giáp, Bắc Mỹ Phú, Ngũ Hành Sơn, Đà Nẵng",
    latitude: 16.0544,
    longitude: 108.2469,
    priceLevel: 3,
    avgPriceVnd: 1650000,
    description: "Khách sạn 5 sao cao cấp tọa lạc đối diện bãi biển Mỹ Khê xinh đẹp, có phòng ốc hiện đại view biển trực diện, hồ bơi vô cực và buffet sáng phong phú.",
    images: [
      { url: "https://images.unsplash.com/photo-1566073771259-6a8506099945?w=1200&auto=format&fit=crop&q=80", caption: "Khách sạn view biển sang trọng trên đường Võ Nguyên Giáp" }
    ],
    openingHours: "Mở cả ngày",
    tags: ["5 sao", "view biển", "mỹ khê", "hồ bơi", "buffet sáng"],
    rating: 4.6,
    reviewCount: 320,
    popularity: 92,
    priceSource: "MANUAL",
    createdAt: "2026-08-12T02:15:00.000Z",
  },
  {
    id: "pl-dn-05",
    slug: "khu-du-lich-sun-world-ba-na-hills-da-nang",
    name: "Khu Du Lịch Sun World Ba Na Hills",
    category: "ACTIVITY",
    city: "Đà Nẵng",
    address: "Thôn An Sơn, Xã Hòa Ninh, Huyện Hòa Vang, TP. Đà Nẵng",
    latitude: 15.9977,
    longitude: 107.9853,
    priceLevel: 3,
    avgPriceVnd: 900000,
    description: "Chốn bồng lai tiên cảnh trên đỉnh Bà Nà ở độ cao 1.487m với cây Cầu Vàng vắt ngang lưng trời nâng đỡ bởi đôi bàn tay khổng lồ, Làng Pháp cổ tích và công viên trong nhà Fantasy Park.",
    images: [
      { url: "https://images.unsplash.com/photo-1559592413-7cec4d0cae2b?w=1200&auto=format&fit=crop&q=80", caption: "Cầu Vàng Bà Nà Hills nổi tiếng toàn cầu giữa làn sương mây" }
    ],
    openingHours: "07:30 - 21:00",
    tags: ["cầu vàng", "bà nà hills", "cáp treo", "làng pháp", "vui chơi giải trí"],
    rating: 4.8,
    reviewCount: 1450,
    popularity: 99,
    priceSource: "MANUAL",
    createdAt: "2026-08-12T02:15:00.000Z",
  },

  // ==========================================
  // HỘI AN
  // ==========================================
  {
    id: "pl-ha-01",
    slug: "pho-co-hoi-an-hoi-an",
    name: "Phố Cổ Hội An",
    category: "ATTRACTION",
    city: "Hội An",
    address: "Trần Phú - Nguyễn Thái Học - Bạch Đằng, Minh An, Hội An",
    latitude: 15.8775,
    longitude: 108.3260,
    priceLevel: 1,
    avgPriceVnd: 120000,
    description: "Di sản văn hóa thế giới UNESCO bảo tồn gần như nguyên vẹn hơn 1.000 di tích kiến trúc nhà cổ mái ngói rêu phong, hội quán người Hoa và hàng ngàn lồng đèn lụa lung linh bên dòng sông Hoài.",
    images: [
      { url: "https://images.unsplash.com/photo-1552832230-c0197dd311b5?w=1200&auto=format&fit=crop&q=80", caption: "Đêm phố cổ Hội An huyền ảo với hàng ngàn ánh đèn lồng" }
    ],
    openingHours: "Mở cả ngày",
    tags: ["unesco", "di sản thế giới", "đèn lồng", "phố cổ", "nhà cổ"],
    rating: 4.9,
    reviewCount: 1620,
    popularity: 100,
    priceSource: "MANUAL",
    createdAt: "2026-08-12T02:15:00.000Z",
  },
  {
    id: "pl-ha-02",
    slug: "banh-mi-phuong-hoi-an-hoi-an",
    name: "Bánh Mì Phượng Hội An",
    category: "RESTAURANT",
    city: "Hội An",
    address: "2B Phan Chu Trinh, Cẩm Châu, TP. Hội An",
    latitude: 15.8753,
    longitude: 108.3263,
    priceLevel: 1,
    avgPriceVnd: 35000,
    description: "Được cố đầu bếp thế giới Anthony Bourdain khen ngợi là 'bản hòa âm hương vị trong bánh mì'. Ổ bánh mì nóng giòn ngập tràn thịt nướng, pate béo, xíu mại, chả lụa và sốt bí truyền.",
    images: [
      { url: "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=1200&auto=format&fit=crop&q=80", caption: "Bánh mì Phượng đầy ắp nhân thịt pate sốt đậm đà" }
    ],
    openingHours: "06:30 - 21:00",
    tags: ["bánh mì", "nổi tiếng thế giới", "đường phố", "ẩm thực hội an"],
    rating: 4.7,
    reviewCount: 980,
    popularity: 98,
    priceSource: "MANUAL",
    createdAt: "2026-08-12T02:15:00.000Z",
  },
  {
    id: "pl-ha-03",
    slug: "thuyen-tha-hoa-dang-song-hoai-hoi-an",
    name: "Thuyền Thả Hoa Đăng Sông Hoài",
    category: "ACTIVITY",
    city: "Hội An",
    address: "Bến thuyền sông Hoài, Đường Bạch Đằng, Minh An, Hội An",
    latitude: 15.8770,
    longitude: 108.3268,
    priceLevel: 1,
    avgPriceVnd: 150000,
    description: "Trải nghiệm ngồi thuyền gỗ mộc mạc bồng bềnh giữa dòng sông Hoài về đêm, tự tay thả những chiếc đèn hoa đăng lung linh cầu chúc bình an và may mắn.",
    images: [
      { url: "https://images.unsplash.com/photo-1552832230-c0197dd311b5?w=1200&auto=format&fit=crop&q=80", caption: "Ánh sáng hoa đăng trôi lững lờ trên dòng sông Hoài huyền bí" }
    ],
    openingHours: "17:30 - 21:30",
    tags: ["thả đèn", "hoa đăng", "thuyền sông hoài", "lãng mạn", "về đêm"],
    rating: 4.8,
    reviewCount: 650,
    popularity: 96,
    priceSource: "MANUAL",
    createdAt: "2026-08-12T02:15:00.000Z",
  },

  // ==========================================
  // HUẾ
  // ==========================================
  {
    id: "pl-hu-01",
    slug: "dai-noi-kinh-thanh-hue-hue",
    name: "Đại Nội Kinh Thành Huế",
    category: "ATTRACTION",
    city: "Huế",
    address: "Đường 23 Tháng 8, Thuận Hòa, TP. Huế",
    latitude: 16.4698,
    longitude: 107.5786,
    priceLevel: 2,
    avgPriceVnd: 200000,
    description: "Trung tâm quyền lực tối cao của 13 vị vua triều Nguyễn (1802-1945), di sản văn hóa thế giới UNESCO với Ngọ Môn oai nghiêm, Điện Thái Hòa dát vàng và Tử Cấm Thành uy nghiêm cổ kính.",
    images: [
      { url: "https://images.unsplash.com/photo-1544644181-1484b3fdfc62?w=1200&auto=format&fit=crop&q=80", caption: "Ngọ Môn oai nghiêm rực rỡ nắng vàng cố đô Huế" }
    ],
    openingHours: "07:00 - 17:30",
    tags: ["đại nội", "kinh thành huế", "triều nguyễn", "unesco", "lịch sử"],
    rating: 4.9,
    reviewCount: 810,
    popularity: 97,
    priceSource: "MANUAL",
    createdAt: "2026-08-12T02:15:00.000Z",
  },
  {
    id: "pl-hu-02",
    slug: "bun-bo-hue-mu-roi-hue",
    name: "Bún Bò Huế Mụ Rơi",
    category: "RESTAURANT",
    city: "Huế",
    address: "Số 40 Nguyễn Chí Diểu, Thuận Thành, TP. Huế",
    latitude: 16.4715,
    longitude: 107.5842,
    priceLevel: 1,
    avgPriceVnd: 50000,
    description: "Quán bún bò lâu đời chuẩn vị Huế gốc với nước dùng thơm nức sả tươi và mắm ruốc thanh ngọt, khoanh giò heo ninh mềm, chả cua quết tay dai giòn thơm ngon.",
    images: [
      { url: "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=1200&auto=format&fit=crop&q=80", caption: "Tô bún bò Huế thơm lừng mùi mắm ruốc và sả tươi" }
    ],
    openingHours: "06:00 - 11:30",
    tags: ["bún bò huế", "chuẩn vị gốc", "mụ rơi", "ăn sáng"],
    rating: 4.7,
    reviewCount: 390,
    popularity: 93,
    priceSource: "MANUAL",
    createdAt: "2026-08-12T02:15:00.000Z",
  },

  // ==========================================
  // HÀ NỘI
  // ==========================================
  {
    id: "pl-hn-01",
    slug: "ho-hoan-kiem-den-ngoc-son-ha-noi",
    name: "Hồ Hoàn Kiếm & Đền Ngọc Sơn",
    category: "ATTRACTION",
    city: "Hà Nội",
    address: "Đinh Tiên Hoàng, Hàng Trống, Hoàn Kiếm, Hà Nội",
    latitude: 21.0285,
    longitude: 105.8542,
    priceLevel: 1,
    avgPriceVnd: 30000,
    description: "Trái tim của thủ đô nghìn năm văn hiến với Tháp Rùa cổ kính giữa mặt hồ xanh biếc, cầu Thê Húc uốn cong màu son đỏ rực dẫn vào Đền Ngọc Sơn linh thiêng.",
    images: [
      { url: "https://images.unsplash.com/photo-1583417319070-4a69db38a482?w=1200&auto=format&fit=crop&q=80", caption: "Cầu Thê Húc đỏ son dẫn lối vào đền Ngọc Sơn" }
    ],
    openingHours: "07:00 - 18:00",
    tags: ["hồ gươm", "đền ngọc sơn", "cầu thê húc", "tháp rùa", "trung tâm hà nội"],
    rating: 4.8,
    reviewCount: 1120,
    popularity: 99,
    priceSource: "MANUAL",
    createdAt: "2026-08-12T02:15:00.000Z",
  },
  {
    id: "pl-hn-02",
    slug: "ca-phe-giang-ca-phe-trung-ha-noi",
    name: "Cà Phê Giảng (Cà Phê Trứng)",
    category: "RESTAURANT",
    city: "Hà Nội",
    address: "39 Nguyễn Hữu Huân, Hàng Bạc, Hoàn Kiếm, Hà Nội",
    latitude: 21.0330,
    longitude: 105.8540,
    priceLevel: 1,
    avgPriceVnd: 40000,
    description: "Cái nôi sinh ra món cà phê trứng trứ danh từ năm 1946 do cụ Nguyễn Văn Giảng sáng tạo. Lớp kem trứng đánh bông xốp béo ngậy kết hợp hoàn hảo cùng cà phê Robusta đậm đà.",
    images: [
      { url: "https://images.unsplash.com/photo-1509042239860-f550ce710b93?w=1200&auto=format&fit=crop&q=80", caption: "Tách cà phê trứng vàng ươm béo ngậy thơm nức lòng" }
    ],
    openingHours: "07:00 - 22:00",
    tags: ["cà phê trứng", "giảng cafe", "đặc sản hà nội", "lâu đời"],
    rating: 4.8,
    reviewCount: 840,
    popularity: 97,
    priceSource: "MANUAL",
    createdAt: "2026-08-12T02:15:00.000Z",
  },

  // ==========================================
  // TP. HỒ CHÍ MINH
  // ==========================================
  {
    id: "pl-hcm-01",
    slug: "dinh-doc-lap-hoi-truong-thong-nhat-tp-ho-chi-minh",
    name: "Dinh Độc Lập (Hội Trường Thống Nhất)",
    category: "ATTRACTION",
    city: "TP. Hồ Chí Minh",
    address: "135 Nam Kỳ Khởi Nghĩa, Bến Thành, Quận 1, TP. Hồ Chí Minh",
    latitude: 10.7770,
    longitude: 106.6953,
    priceLevel: 1,
    avgPriceVnd: 65000,
    description: "Di tích lịch sử quốc gia đặc biệt chứng kiến thời khắc lịch sử ngày 30/4/1975. Tòa nhà mang kiến trúc kết hợp triết lý phương Đông hiện đại với khuôn viên rợp bóng cây cổ thụ.",
    images: [
      { url: "https://images.unsplash.com/photo-1544644181-1484b3fdfc62?w=1200&auto=format&fit=crop&q=80", caption: "Mặt tiền Dinh Độc Lập trang nghiêm giữa công viên cây xanh" }
    ],
    openingHours: "08:00 - 16:30",
    tags: ["dinh độc lập", "lịch sử", "quận 1", "kiến trúc"],
    rating: 4.7,
    reviewCount: 760,
    popularity: 96,
    priceSource: "MANUAL",
    createdAt: "2026-08-12T02:15:00.000Z",
  },
  {
    id: "pl-hcm-02",
    slug: "buyt-song-sai-gon-saigon-waterbus-tp-ho-chi-minh",
    name: "Buýt Sông Sài Gòn (Saigon Waterbus)",
    category: "ACTIVITY",
    city: "TP. Hồ Chí Minh",
    address: "Bến Bạch Đằng, Số 10B Tôn Đức Thắng, Bến Nghé, Quận 1, TP. HCM",
    latitude: 10.7728,
    longitude: 106.7065,
    priceLevel: 1,
    avgPriceVnd: 30000,
    description: "Trải nghiệm ngắm trọn vẹn cảnh sắc Sài Gòn hoa lệ từ lòng sông với Landmark 81 sừng sững chọc trời và những cây cầu hiện đại bắc qua sông Sài Gòn.",
    images: [
      { url: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=1200&auto=format&fit=crop&q=80", caption: "Tàu buýt sông lướt sóng nhìn ngắm tòa nhà Landmark 81" }
    ],
    openingHours: "07:00 - 20:00",
    tags: ["waterbus", "sông sài gòn", "ngắm cảnh", "bến bạch đằng", "giá rẻ"],
    rating: 4.7,
    reviewCount: 580,
    popularity: 94,
    priceSource: "MANUAL",
    createdAt: "2026-08-12T02:15:00.000Z",
  },

  // ==========================================
  // NHA TRANG
  // ==========================================
  {
    id: "pl-nt-01",
    slug: "thap-ba-ponagar-nha-trang-nha-trang",
    name: "Tháp Bà Ponagar Nha Trang",
    category: "ATTRACTION",
    city: "Nha Trang",
    address: "Đường 2 Tháng 4, Vĩnh Phước, TP. Nha Trang",
    latitude: 12.2655,
    longitude: 109.1958,
    priceLevel: 1,
    avgPriceVnd: 30000,
    description: "Quần thể đền tháp Chăm Pa cổ kính xây dựng từ thế kỷ 8 đến 13 tọa lạc trên ngọn đồi nhỏ bên cửa sông Cái, nơi tôn thờ nữ thần Ponagar linh thiêng.",
    images: [
      { url: "https://images.unsplash.com/photo-1568605117036-5fe5e7bab0b7?w=1200&auto=format&fit=crop&q=80", caption: "Cụm tháp Chăm gạch nung sừng sững bên cửa sông Cái" }
    ],
    openingHours: "06:00 - 17:30",
    tags: ["tháp bà ponagar", "chăm pa", "di tích lịch sử", "tâm linh"],
    rating: 4.7,
    reviewCount: 680,
    popularity: 95,
    priceSource: "MANUAL",
    createdAt: "2026-08-12T02:15:00.000Z",
  },
  {
    id: "pl-nt-02",
    slug: "lan-bien-ngam-san-ho-hon-mun-nha-trang",
    name: "Lặn Biển Ngắm San Hô Hòn Mun",
    category: "ACTIVITY",
    city: "Nha Trang",
    address: "Khu bảo tồn biển Hòn Mun, Vịnh Nha Trang",
    latitude: 12.1670,
    longitude: 109.3030,
    priceLevel: 3,
    avgPriceVnd: 600000,
    description: "Khu bảo tồn biển sinh thái đa dạng bậc nhất Việt Nam với hơn 1.500 loài sinh vật biển và rạn san hô rực rỡ sắc màu, trải nghiệm lặn bình dưỡng khí đỉnh cao.",
    images: [
      { url: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=1200&auto=format&fit=crop&q=80", caption: "Làn nước trong vắt lặn ngắm rạn san hô Hòn Mun" }
    ],
    openingHours: "07:30 - 15:00",
    tags: ["lặn biển", "hòn mun", "san hô", "sinh thái biển", "vịnh nha trang"],
    rating: 4.9,
    reviewCount: 420,
    popularity: 96,
    priceSource: "MANUAL",
    createdAt: "2026-08-12T02:15:00.000Z",
  },
];

export const MOCK_REVIEWS: PlaceReview[] = [
  {
    id: "rv-01",
    placeId: "pl-dl-01",
    userName: "Lan Nguyễn",
    rating: 5,
    comment: "Không gian thoáng đãng ngay trung tâm, nhìn ra hồ Xuân Hương rất mát mẻ. Buổi chiều tối ăn bánh tráng nướng, uống sữa đậu nành rất thích.",
    createdAt: "2026-10-10T14:20:00.000Z",
    status: "approved",
    helpful: 12,
  },
  {
    id: "rv-02",
    placeId: "pl-dl-03",
    userName: "Thảo Vy",
    rating: 5,
    comment: "Hương vị lẩu gà lá é ở đây vẫn là chuẩn nhất Đà Lạt. Nước dùng nấu ngọt xương thanh, thịt gà ta đồi chắc nịch không bị bở.",
    createdAt: "2026-10-12T19:30:00.000Z",
    status: "approved",
    helpful: 18,
  },
  {
    id: "rv-03",
    placeId: "pl-dn-01",
    userName: "Minh Trần",
    rating: 5,
    comment: "Cầu Rồng phun lửa và nước lúc 21h cuối tuần rất hoành tráng! Đứng ở phía đuôi rồng để ngắm trọn vẹn và không bị ướt.",
    createdAt: "2026-10-14T21:45:00.000Z",
    status: "approved",
    helpful: 25,
  },
  {
    id: "rv-04",
    placeId: "pl-ha-02",
    userName: "Nguyễn Văn Du Khách",
    rating: 5,
    comment: "Bánh mì giòn rụm ngập sốt bơ pate thịt nướng theo công thức nổi tiếng thế giới. Rất xứng đáng xếp hàng chờ mua!",
    createdAt: "2026-10-15T08:15:00.000Z",
    status: "approved",
    helpful: 19,
  },
  {
    id: "rv-05",
    placeId: "pl-dl-05",
    userName: "Nguyễn Văn Du Khách",
    rating: 5,
    comment: "Khách sạn nằm ngay trung tâm rất tiện đi bộ ra chợ đêm. Phòng ốc sạch sẽ, cách âm tốt và buffet sáng ngon miệng.",
    createdAt: "2026-10-16T10:00:00.000Z",
    status: "pending",
    helpful: 0,
  },
];

export const MOCK_POSTS: CommunityPost[] = [
  {
    id: "po-01",
    title: "Kinh nghiệm du lịch Đà Lạt 3 ngày 2 đêm tự túc chỉ 2.3 triệu/người",
    excerpt: "Lịch trình tối ưu chi phí săn mây bình minh Đồi Đa Phú, thưởng thức lẩu gà lá é Tao Ngộ và cà phê thung lũng Túi Mơ To thơ mộng.",
    authorName: "Lan Nguyễn",
    city: "Đà Lạt",
    days: 3,
    budgetVnd: 2300000,
    likes: 64,
    comments: 4,
    tags: ["đà lạt", "săn mây", "tiết kiệm", "ẩm thực"],
    createdAt: "2026-10-15T08:00:00.000Z",
    featured: true,
  },
  {
    id: "po-02",
    title: "Đà Nẵng - Hội An: Lịch trình 3N2Đ chụp ảnh 'cháy máy' cho cặp đôi",
    excerpt: "Kết hợp tắm biển Mỹ Khê, ngắm cầu Rồng phun lửa, chèo thuyền thả hoa đăng sông Hoài và check-in Cầu Vàng Bà Nà Hills.",
    authorName: "Minh Trần",
    city: "Đà Nẵng",
    days: 3,
    budgetVnd: 3500000,
    likes: 82,
    comments: 3,
    tags: ["đà nẵng", "hội an", "couple", "nhiếp ảnh"],
    createdAt: "2026-10-14T09:30:00.000Z",
    featured: true,
  },
  {
    id: "po-03",
    title: "Khám phá nét cổ kính xứ Huế 2 ngày 1 đêm: Hành trình về miền Di sản",
    excerpt: "Thăm Hoàng Cung Đại Nội, chiêm ngưỡng nghệ thuật khảm sành sứ Lăng Khải Định, nghe ca Huế trên sông Hương và ăn bánh bèo Bà Đỏ.",
    authorName: "Hoàng Nam",
    city: "Huế",
    days: 2,
    budgetVnd: 1800000,
    likes: 45,
    comments: 2,
    tags: ["huế", "đại nội", "lăng tẩm", "di sản unesco"],
    createdAt: "2026-10-12T14:15:00.000Z",
    featured: false,
  },
  {
    id: "po-04",
    title: "Food tour Hà Nội 24 giờ: Ăn sập 36 phố phường với 500k",
    excerpt: "Bắt đầu ngày mới bằng phở bò Bát Đàn, cà phê trứng Giảng béo ngậy, bún chả nướng than hoa và kem Tràng Tiền dạo quanh hồ Gươm.",
    authorName: "Thảo Vy",
    city: "Hà Nội",
    days: 1,
    budgetVnd: 500000,
    likes: 56,
    comments: 2,
    tags: ["hà nội", "food tour", "phở bát đàn", "cà phê trứng"],
    createdAt: "2026-10-11T16:45:00.000Z",
    featured: false,
  },
];

/** Các thành phố có dữ liệu — dùng cho filter và bộ chọn nhanh. */
export const CITIES = [
  "Đà Lạt",
  "Đà Nẵng",
  "Hội An",
  "Huế",
  "Hà Nội",
  "TP. Hồ Chí Minh",
  "Nha Trang",
];

export const CATEGORIES = [
  "ATTRACTION",
  "RESTAURANT",
  "HOTEL",
  "ACTIVITY",
] as const;

/**
 * Lọc + phân trang — mô phỏng đúng logic của `listPlaces`
 */
export function mockPlacesPage(params: {
  category?: string;
  city?: string;
  minRating?: number;
  maxPrice?: number;
  search?: string;
  sort?: string;
  page?: number;
  limit?: number;
}) {
  const {
    category,
    city,
    minRating = 0,
    maxPrice,
    search = "",
    sort = "-popularity",
    page = 1,
    limit = 12,
  } = params;

  let list = MOCK_PLACES.filter((p) => {
    if (category && p.category !== category) return false;
    if (city && p.city !== city) return false;
    if (minRating && (p.rating ?? 0) < minRating) return false;
    if (maxPrice !== undefined && (p.avgPriceVnd ?? 0) > maxPrice) return false;
    if (search && !p.name.toLowerCase().includes(search.toLowerCase()))
      return false;
    return true;
  });

  const desc = sort.startsWith("-");
  const field = desc ? sort.slice(1) : sort;
  list = [...list].sort((a, b) => {
    const av =
      field === "rating"
        ? (a.rating ?? 0)
        : field === "avgPriceVnd"
          ? (a.avgPriceVnd ?? 0)
          : (a.popularity ?? 0);
    const bv =
      field === "rating"
        ? (b.rating ?? 0)
        : field === "avgPriceVnd"
          ? (b.avgPriceVnd ?? 0)
          : (b.popularity ?? 0);
    return desc ? bv - av : av - bv;
  });

  const total = list.length;
  const start = (page - 1) * limit;

  return {
    data: list.slice(start, start + limit),
    pagination: {
      page,
      limit,
      total,
      pages: Math.max(Math.ceil(total / limit), 1),
    },
  };
}
