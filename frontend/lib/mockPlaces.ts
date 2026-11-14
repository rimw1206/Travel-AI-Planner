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

  // ==========================================
  // PHÚ QUỐC
  // ==========================================
  {
    id: "pl-pq-01",
    slug: "vinwonders-phu-quoc",
    name: "VinWonders Phú Quốc",
    category: "ATTRACTION",
    city: "Phú Quốc",
    address: "Bãi Dài, Gành Dầu, TP. Phú Quốc, Kiên Giang",
    latitude: 10.3328,
    longitude: 103.8569,
    priceLevel: 4,
    avgPriceVnd: 950000,
    description: "Công viên chủ đề lớn nhất Việt Nam quy mô hàng đầu châu Á với 6 phân khu kỳ quan thế giới, công viên nước khổng lồ và Thủy Cung hình rùa biển khổng lồ.",
    images: [
      { url: "https://images.unsplash.com/photo-1513836279014-a89f7a76ae86?w=1200&auto=format&fit=crop&q=80", caption: "Cung điện Hải Vương hình rùa khổng lồ tại VinWonders Phú Quốc" }
    ],
    openingHours: "09:00 - 19:30",
    tags: ["vinwonders", "công viên chủ đề", "thủy cung", "bãi dài", "vui chơi giải trí"],
    rating: 4.8,
    reviewCount: 650,
    popularity: 98,
    priceSource: "MANUAL",
    createdAt: "2026-11-01T00:00:00.000Z",
  },
  {
    id: "pl-pq-02",
    slug: "bai-sao-phu-quoc",
    name: "Bãi Sao Phú Quốc",
    category: "ATTRACTION",
    city: "Phú Quốc",
    address: "Bãi Sao, Phường An Thới, TP. Phú Quốc, Kiên Giang",
    latitude: 10.0520,
    longitude: 104.0320,
    priceLevel: 1,
    avgPriceVnd: 0,
    description: "Bãi biển đẹp bậc nhất đảo Phú Quốc với bãi cát trắng mịn như kem trải dài hình cánh cung ôm trọn làn nước trong vắt phẳng lặng màu xanh ngọc bích.",
    images: [
      { url: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=1200&auto=format&fit=crop&q=80", caption: "Bãi cát trắng mịn và làn nước trong xanh ngọc bích tại Bãi Sao" }
    ],
    openingHours: "Mở cả ngày",
    tags: ["bãi sao", "biển đẹp", "cát trắng", "an thới", "tắm biển"],
    rating: 4.7,
    reviewCount: 520,
    popularity: 96,
    priceSource: "MANUAL",
    createdAt: "2026-11-01T00:00:00.000Z",
  },
  {
    id: "pl-pq-03",
    slug: "bun-quay-kien-xay-bach-dang",
    name: "Bún Quậy Kiến Xây Bạch Đằng",
    category: "RESTAURANT",
    city: "Phú Quốc",
    address: "28 Bạch Đằng, Phường Dương Đông, TP. Phú Quốc, Kiên Giang",
    latitude: 10.2178,
    longitude: 103.9602,
    priceLevel: 1,
    avgPriceVnd: 65000,
    description: "Quán bún quậy trứ danh nhất đảo ngọc với phong cách tự pha nước chấm độc đáo, chả tôm mực tươi quết nóng bốc khói nghi ngút.",
    images: [
      { url: "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=1200&auto=format&fit=crop&q=80", caption: "Tô bún quậy hải sản tươi rói nghi ngút khói thơm lừng" }
    ],
    openingHours: "07:00 - 22:30",
    tags: ["bún quậy", "kiến xây", "đặc sản phú quốc", "hải sản tươi", "dương đông"],
    rating: 4.6,
    reviewCount: 490,
    popularity: 94,
    priceSource: "MANUAL",
    createdAt: "2026-11-01T00:00:00.000Z",
  },
  {
    id: "pl-pq-04",
    slug: "cap-treo-hon-thom-sun-world",
    name: "Cáp Treo Hòn Thơm Sun World",
    category: "ACTIVITY",
    city: "Phú Quốc",
    address: "Bãi Đất Đỏ, Phường An Thới, TP. Phú Quốc, Kiên Giang",
    latitude: 10.0280,
    longitude: 104.0120,
    priceLevel: 3,
    avgPriceVnd: 650000,
    description: "Tuyến cáp treo 3 dây vượt biển dài nhất thế giới ngắm trọn vẹn cụm đảo An Thới trước khi thỏa thích vui chơi tại công viên nước Aquatopia.",
    images: [
      { url: "https://images.unsplash.com/photo-1544644181-1484b3fdfc62?w=1200&auto=format&fit=crop&q=80", caption: "Cáp treo vượt biển Hòn Thơm nhìn xuống các hòn đảo ngọc tuyệt đẹp" }
    ],
    openingHours: "08:30 - 17:30",
    tags: ["cáp treo hòn thơm", "sun world", "kỷ lục guinness", "công viên nước", "an thới"],
    rating: 4.9,
    reviewCount: 710,
    popularity: 99,
    priceSource: "MANUAL",
    createdAt: "2026-11-01T00:00:00.000Z",
  },

  // ==========================================
  // SA PA
  // ==========================================
  {
    id: "pl-sp-01",
    slug: "ban-cat-cat-sa-pa",
    name: "Bản Cát Cát",
    category: "ATTRACTION",
    city: "Sa Pa",
    address: "Xã San Sả Hồ, Thị xã Sa Pa, Lào Cai",
    latitude: 22.3275,
    longitude: 103.8340,
    priceLevel: 2,
    avgPriceVnd: 150000,
    description: "Bản làng cổ của người H'Mông với cọn nước khổng lồ bằng tre, thác Tiên Sa bọt tung trắng xóa và cầu treo thơ mộng nép mình dưới chân dãy Hoàng Liên Sơn.",
    images: [
      { url: "https://images.unsplash.com/photo-1528127269322-539801943592?w=1200&auto=format&fit=crop&q=80", caption: "Dòng suối và cọn nước tre đặc trưng tại bản Cát Cát" }
    ],
    openingHours: "06:00 - 18:00",
    tags: ["bản cát cát", "h'mông", "ruộng bậc thang", "thác nước", "văn hóa tây bắc"],
    rating: 4.7,
    reviewCount: 560,
    popularity: 95,
    priceSource: "MANUAL",
    createdAt: "2026-11-01T00:00:00.000Z",
  },
  {
    id: "pl-sp-02",
    slug: "chinh-phuc-dinh-fansipan-sa-pa",
    name: "Chinh Phục Đỉnh Fansipan - Sun World Fansipan Legend",
    category: "ACTIVITY",
    city: "Sa Pa",
    address: "Tuyến cáp treo Fansipan, Sa Pa, Lào Cai",
    latitude: 22.3033,
    longitude: 103.7753,
    priceLevel: 3,
    avgPriceVnd: 850000,
    description: "Chạm tay vào cột mốc Nóc nhà Đông Dương cao 3.143m huyền thoại qua hệ thống cáp treo kỷ lục và chiêm bái quần thể tâm linh Phật giáo Đại tượng Phật A Di Đà.",
    images: [
      { url: "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=1200&auto=format&fit=crop&q=80", caption: "Cột mốc đỉnh Fansipan 3.143m kiêu hãnh trên biển mây trắng" }
    ],
    openingHours: "07:30 - 17:30",
    tags: ["fansipan", "nóc nhà đông dương", "cáp treo", "đại tượng phật", "sun world"],
    rating: 4.9,
    reviewCount: 820,
    popularity: 99,
    priceSource: "MANUAL",
    createdAt: "2026-11-01T00:00:00.000Z",
  },

  // ==========================================
  // NINH BÌNH
  // ==========================================
  {
    id: "pl-nb-01",
    slug: "quan-the-danh-thang-trang-an-ninh-binh",
    name: "Quần Thể Danh Thắng Tràng An",
    category: "ATTRACTION",
    city: "Ninh Bình",
    address: "Ninh Xuân, Huyện Hoa Lư, Ninh Bình",
    latitude: 20.2530,
    longitude: 105.9080,
    priceLevel: 2,
    avgPriceVnd: 250000,
    description: "Di sản Văn hóa và Thiên nhiên thế giới UNESCO kép đầu tiên của Đông Nam Á với hành trình đi đò xuyên qua các hang động ngập nước kỳ bí và thung lũng đá vôi xanh ngát.",
    images: [
      { url: "https://images.unsplash.com/photo-1528127269322-539801943592?w=1200&auto=format&fit=crop&q=80", caption: "Thuyền nan lướt trên làn nước xanh ngọc bích phẳng lặng tại Tràng An" }
    ],
    openingHours: "07:00 - 17:00",
    tags: ["tràng an", "di sản unesco", "đi đò", "hang động", "hoa lư"],
    rating: 4.9,
    reviewCount: 760,
    popularity: 99,
    priceSource: "MANUAL",
    createdAt: "2026-11-01T00:00:00.000Z",
  },
  {
    id: "pl-nb-02",
    slug: "hang-mua-dinh-ngoa-long-ninh-binh",
    name: "Hang Múa & Đỉnh Ngoạ Long",
    category: "ATTRACTION",
    city: "Ninh Bình",
    address: "Thôn Khê Hạ, Ninh Xuân, Hoa Lư, Ninh Bình",
    latitude: 20.2315,
    longitude: 105.9420,
    priceLevel: 2,
    avgPriceVnd: 100000,
    description: "Chinh phục gần 500 bậc thang đá uốn lượn lên đỉnh núi Ngọa Long ngắm toàn cảnh dòng sông Ngô Đồng và thung lũng lúa Tam Cốc đẹp mê đắm.",
    images: [
      { url: "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=1200&auto=format&fit=crop&q=80", caption: "Đỉnh Ngọa Long Hang Múa nhìn bao quát thung lũng lúa Tam Cốc tuyệt đẹp" }
    ],
    openingHours: "06:00 - 19:00",
    tags: ["hang múa", "ngọa long", "bậc thang đá", "check-in", "view đẹp nhất"],
    rating: 4.8,
    reviewCount: 610,
    popularity: 97,
    priceSource: "MANUAL",
    createdAt: "2026-11-01T00:00:00.000Z",
  },

  // ==========================================
  // QUY NHƠN
  // ==========================================
  {
    id: "pl-qn-01",
    slug: "eo-gio-quy-nhon",
    name: "Eo Gió Quy Nhơn",
    category: "ATTRACTION",
    city: "Quy Nhơn",
    address: "Xã Nhơn Lý, TP. Quy Nhơn, Bình Định",
    latitude: 13.9180,
    longitude: 109.2970,
    priceLevel: 1,
    avgPriceVnd: 25000,
    description: "Cung đường đi bộ ven sườn núi đá ngoạn mục ôm trọn eo biển hút gió lộng, nơi được ví như đảo Jeju của Việt Nam với làn nước biển trong xanh ngăn ngắt.",
    images: [
      { url: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=1200&auto=format&fit=crop&q=80", caption: "Cung đường ven biển uốn lượn ngoạn mục tại Eo Gió Quy Nhơn" }
    ],
    openingHours: "06:00 - 18:30",
    tags: ["eo gió", "nhơn lý", "cung đường biển", "check-in", "gió lộng"],
    rating: 4.8,
    reviewCount: 540,
    popularity: 96,
    priceSource: "MANUAL",
    createdAt: "2026-11-01T00:00:00.000Z",
  },
  {
    id: "pl-qn-02",
    slug: "bai-tam-ky-co-quy-nhon",
    name: "Bãi Tắm Kỳ Co",
    category: "ATTRACTION",
    city: "Quy Nhơn",
    address: "Xã Nhơn Lý, TP. Quy Nhơn, Bình Định",
    latitude: 13.9290,
    longitude: 109.3080,
    priceLevel: 2,
    avgPriceVnd: 140000,
    description: "Bãi biển được mệnh danh Maldives của Việt Nam với bờ cát trắng phau uốn cong mềm mại, làn nước biển hai màu trong vắt nhìn thấu đáy.",
    images: [
      { url: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=1200&auto=format&fit=crop&q=80", caption: "Làn nước trong xanh hai màu tuyệt đẹp tại bãi biển Kỳ Co" }
    ],
    openingHours: "07:00 - 18:00",
    tags: ["kỳ co", "maldives việt nam", "biển đẹp", "cát trắng", "tắm biển"],
    rating: 4.8,
    reviewCount: 480,
    popularity: 95,
    priceSource: "MANUAL",
    createdAt: "2026-11-01T00:00:00.000Z",
  },

  // ==========================================
  // VŨNG TÀU
  // ==========================================
  {
    id: "pl-vt-01",
    slug: "tuong-chua-kito-vua-vung-tau",
    name: "Tượng Chúa Kitô Vua Vũng Tàu",
    category: "ATTRACTION",
    city: "Vũng Tàu",
    address: "Đỉnh Núi Nhỏ, Phường 2, TP. Vũng Tàu, Bà Rịa - Vũng Tàu",
    latitude: 10.3260,
    longitude: 107.0845,
    priceLevel: 1,
    avgPriceVnd: 0,
    description: "Bức tượng Chúa dang tay lớn nhất châu Á cao 32 mét trên đỉnh Núi Nhỏ, leo gần 1.000 bậc thang đá và bước ra hai cánh tay tượng để ngắm trọn vẹn biển xanh.",
    images: [
      { url: "https://images.unsplash.com/photo-1544644181-1484b3fdfc62?w=1200&auto=format&fit=crop&q=80", caption: "Tượng Chúa dang tay sừng sững trên đỉnh Núi Nhỏ đón gió biển" }
    ],
    openingHours: "07:00 - 17:00",
    tags: ["tượng chúa kito", "núi nhỏ", "kỷ lục châu á", "ngắm cảnh", "miễn phí"],
    rating: 4.8,
    reviewCount: 630,
    popularity: 97,
    priceSource: "MANUAL",
    createdAt: "2026-11-01T00:00:00.000Z",
  },
  {
    id: "pl-vt-02",
    slug: "banh-khot-co-ba-vung-tau",
    name: "Bánh Khọt Cô Ba Vũng Tàu",
    category: "RESTAURANT",
    city: "Vũng Tàu",
    address: "1 Hoàng Hoa Thám, Phường 3, TP. Vũng Tàu, Bà Rịa - Vũng Tàu",
    latitude: 10.3430,
    longitude: 107.0830,
    priceLevel: 1,
    avgPriceVnd: 75000,
    description: "Thương hiệu bánh khọt danh tiếng trong không gian sân vườn hoài cổ, bánh vàng ươm giòn rụm nhân tôm biển tươi rói cuốn rau sống nước mắm ngọt.",
    images: [
      { url: "https://images.unsplash.com/photo-1540420773420-3366772f4999?w=1200&auto=format&fit=crop&q=80", caption: "Dĩa bánh khọt giòn rụm nhân tôm tươi Cô Ba Vũng Tàu" }
    ],
    openingHours: "07:00 - 22:00",
    tags: ["bánh khọt", "cô ba vũng tàu", "đặc sản vũng tàu", "tôm tươi"],
    rating: 4.6,
    reviewCount: 510,
    popularity: 93,
    priceSource: "MANUAL",
    createdAt: "2026-11-01T00:00:00.000Z",
  },

  // ==========================================
  // HẠ LONG
  // ==========================================
  {
    id: "pl-hl-01",
    slug: "quan-the-vinh-ha-long",
    name: "Quần Thể Vịnh Hạ Long",
    category: "ATTRACTION",
    city: "Hạ Long",
    address: "Vịnh Bắc Bộ, TP. Hạ Long, Quảng Ninh",
    latitude: 20.9100,
    longitude: 107.0900,
    priceLevel: 2,
    avgPriceVnd: 290000,
    description: "Kỳ quan thiên nhiên thế giới UNESCO với hàng nghìn hòn đảo đá vôi kỳ vĩ nhô lên giữa mặt nước xanh như ngọc bích, ẩn chứa hệ thống hang động thạch nhũ lung linh.",
    images: [
      { url: "https://images.unsplash.com/photo-1528127269322-539801943592?w=1200&auto=format&fit=crop&q=80", caption: "Hàng nghìn hòn đảo đá vôi kỳ vĩ soi bóng làn nước xanh ngọc vịnh Hạ Long" }
    ],
    openingHours: "07:00 - 17:30",
    tags: ["vịnh hạ long", "di sản unesco", "kỳ quan thế giới", "đảo đá vôi", "du thuyền"],
    rating: 4.9,
    reviewCount: 890,
    popularity: 99,
    priceSource: "MANUAL",
    createdAt: "2026-11-01T00:00:00.000Z",
  },
  {
    id: "pl-hl-02",
    slug: "bao-tang-quang-ninh-ha-long",
    name: "Bảo Tàng Quảng Ninh",
    category: "ATTRACTION",
    city: "Hạ Long",
    address: "Đường Trần Quốc Nghiễn, Hồng Gai, TP. Hạ Long, Quảng Ninh",
    latitude: 20.9500,
    longitude: 107.1020,
    priceLevel: 1,
    avgPriceVnd: 40000,
    description: "Kiệt tác kiến trúc hiện đại bằng kính đen nguyên khối phản chiếu vịnh biển như viên ngọc trai đen huyền bí, trưng bày hệ sinh thái biển và lịch sử ngành than.",
    images: [
      { url: "https://images.unsplash.com/photo-1544644181-1484b3fdfc62?w=1200&auto=format&fit=crop&q=80", caption: "Khối kiến trúc kính đen ấn tượng của Bảo tàng Quảng Ninh bên bờ vịnh" }
    ],
    openingHours: "08:00 - 17:00 (Nghỉ Thứ Hai)",
    tags: ["bảo tàng quảng ninh", "viên ngọc đen", "kiến trúc độc đáo", "lịch sử than đá"],
    rating: 4.8,
    reviewCount: 670,
    popularity: 97,
    priceSource: "MANUAL",
    createdAt: "2026-11-01T00:00:00.000Z",
  },

  // ==========================================
  // CẦN THƠ
  // ==========================================
  {
    id: "pl-ct-01",
    slug: "cho-noi-cai-rang-can-tho",
    name: "Chợ Nổi Cái Răng",
    category: "ATTRACTION",
    city: "Cần Thơ",
    address: "Ngã ba sông Cái Răng, Quận Cái Răng, Cần Thơ",
    latitude: 10.0055,
    longitude: 105.7470,
    priceLevel: 1,
    avgPriceVnd: 0,
    description: "Di sản văn hóa phi vật thể quốc gia lưu giữ trọn vẹn nét văn hóa thương hồ sông nước độc đáo với hàng trăm ghe thuyền chở đầy hoa quả nông sản và cây bẹo quảng cáo.",
    images: [
      { url: "https://images.unsplash.com/photo-1544644181-1484b3fdfc62?w=1200&auto=format&fit=crop&q=80", caption: "Ghe thuyền tấp nập mua bán trái cây buổi sớm tại chợ nổi Cái Răng" }
    ],
    openingHours: "05:00 - 09:00",
    tags: ["chợ nổi cái răng", "văn hóa thương hồ", "cây bẹo", "hủ tiếu lắc", "sông nước"],
    rating: 4.8,
    reviewCount: 600,
    popularity: 97,
    priceSource: "MANUAL",
    createdAt: "2026-11-01T00:00:00.000Z",
  },
  {
    id: "pl-ct-02",
    slug: "ben-ninh-kieu-cau-tinh-yeu-can-tho",
    name: "Bến Ninh Kiều & Cầu Tình Yêu Cần Thơ",
    category: "ATTRACTION",
    city: "Cần Thơ",
    address: "Đường Hai Bà Trưng, Phường Tân An, Quận Ninh Kiều, Cần Thơ",
    latitude: 10.0335,
    longitude: 105.7875,
    priceLevel: 1,
    avgPriceVnd: 0,
    description: "Biểu tượng thi ca sông nước xứ Tây Đô bên bờ ngã ba sông Hậu với công viên tượng Bác và cầu đi bộ ánh sao hình đóa hoa sen uốn lượn rực rỡ sắc màu về đêm.",
    images: [
      { url: "https://images.unsplash.com/photo-1528127269322-539801943592?w=1200&auto=format&fit=crop&q=80", caption: "Cầu đi bộ ánh sao Bến Ninh Kiều lung linh soi bóng dòng sông Hậu" }
    ],
    openingHours: "Mở cả ngày",
    tags: ["bến ninh kiều", "cầu tình yêu", "biểu tượng cần thơ", "sông hậu", "miễn phí"],
    rating: 4.8,
    reviewCount: 580,
    popularity: 96,
    priceSource: "MANUAL",
    createdAt: "2026-11-01T00:00:00.000Z",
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
  "Hà Nội",
  "TP. Hồ Chí Minh",
  "Phú Quốc",
  "Sa Pa",
  "Ninh Bình",
  "Quy Nhơn",
  "Vũng Tàu",
  "Hạ Long",
  "Cần Thơ",
  "Nha Trang",
  "Hội An",
  "Huế",
];

export interface CityMeta {
  name: string;
  badge: string;
  tagline: string;
  image: string;
  accent: string;
}

export const CITY_METAS: Record<string, CityMeta> = {
  "Đà Lạt": {
    name: "Đà Lạt",
    badge: "🌸 Thành phố ngàn hoa",
    tagline: "Khí hậu mát mẻ quanh năm, hồ Tuyền Lâm, đồi chè Cầu Đất và săn mây lãng mạn.",
    image: "https://images.unsplash.com/photo-1579783900882-c0d3dad7b119?w=1200&auto=format&fit=crop&q=80",
    accent: "from-rose-500/80 to-pink-600/90",
  },
  "Đà Nẵng": {
    name: "Đà Nẵng",
    badge: "🌉 Thành phố đáng sống",
    tagline: "Cầu Rồng phun lửa, biển Mỹ Khê trong xanh, Bà Nà Hills và bán đảo Sơn Trà.",
    image: "https://images.unsplash.com/photo-1559592413-7cec4d0cae2b?w=1200&auto=format&fit=crop&q=80",
    accent: "from-blue-600/80 to-cyan-600/90",
  },
  "Hà Nội": {
    name: "Hà Nội",
    badge: "🏛️ Thủ đô ngàn năm văn hiến",
    tagline: "Hồ Hoàn Kiếm, Văn Miếu, 36 phố phường rêu phong và ẩm thực phở truyền thống.",
    image: "https://images.unsplash.com/photo-1583417319070-4a69db38a482?w=1200&auto=format&fit=crop&q=80",
    accent: "from-amber-600/80 to-orange-600/90",
  },
  "TP. Hồ Chí Minh": {
    name: "TP. Hồ Chí Minh",
    badge: "🏙️ Hòn ngọc Viễn Đông",
    tagline: "Dinh Độc Lập, Landmark 81, buýt sông Sài Gòn và nhịp sống đô thị sôi động 24/7.",
    image: "https://images.unsplash.com/photo-1582719508461-905c673771fd?w=1200&auto=format&fit=crop&q=80",
    accent: "from-indigo-600/80 to-purple-600/90",
  },
  "Phú Quốc": {
    name: "Phú Quốc",
    badge: "🏝️ Đảo Ngọc thiên đường",
    tagline: "Bãi Sao cát trắng mịn, VinWonders, Grand World không ngủ và lặn biển san hô.",
    image: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=1200&auto=format&fit=crop&q=80",
    accent: "from-teal-500/80 to-emerald-600/90",
  },
  "Sa Pa": {
    name: "Sa Pa",
    badge: "🏔️ Xứ sở sương mù Tây Bắc",
    tagline: "Đỉnh Fansipan 3.143m, bản Cát Cát, thung lũng Mường Hoa, đèo Ô Quy Hồ tráng lệ.",
    image: "https://images.unsplash.com/photo-1528127269322-539801943592?w=1200&auto=format&fit=crop&q=80",
    accent: "from-emerald-600/80 to-teal-700/90",
  },
  "Ninh Bình": {
    name: "Ninh Bình",
    badge: "🚣 Vịnh Hạ Long trên cạn",
    tagline: "Di sản thế giới Tràng An, Hang Múa đỉnh Ngọa Long, Tam Cốc Bích Động và Chùa Bái Đính.",
    image: "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=1200&auto=format&fit=crop&q=80",
    accent: "from-lime-600/80 to-emerald-700/90",
  },
  "Quy Nhơn": {
    name: "Quy Nhơn",
    badge: "🌊 Maldives của Việt Nam",
    tagline: "Eo Gió ngắm hoàng hôn, bãi tắm Kỳ Co nước 2 màu ngọc bích, tháp Đôi Chăm Pa cổ kính.",
    image: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=1200&auto=format&fit=crop&q=80",
    accent: "from-sky-500/80 to-blue-600/90",
  },
  "Vũng Tàu": {
    name: "Vũng Tàu",
    badge: "🏖️ Phố biển đón gió lộng",
    tagline: "Tượng Chúa Kitô Vua, ngọn Hải Đăng cổ, Mũi Nghinh Phong Cổng Trời và bánh khọt Cô Ba.",
    image: "https://images.unsplash.com/photo-1544644181-1484b3fdfc62?w=1200&auto=format&fit=crop&q=80",
    accent: "from-blue-500/80 to-indigo-600/90",
  },
  "Hạ Long": {
    name: "Hạ Long",
    badge: "⛵ Kỳ quan thiên nhiên thế giới",
    tagline: "Vịnh Hạ Long UNESCO hàng ngàn đảo đá vôi, du thuyền 5 sao, Bảo tàng Quảng Ninh và Sun World.",
    image: "https://images.unsplash.com/photo-1528127269322-539801943592?w=1200&auto=format&fit=crop&q=80",
    accent: "from-cyan-600/80 to-blue-700/90",
  },
  "Cần Thơ": {
    name: "Cần Thơ",
    badge: "🚤 Thủ phủ Tây Đô sông nước",
    tagline: "Chợ nổi Cái Răng sớm mai, Bến Ninh Kiều, Cồn Sơn cá lóc bay và nhà cổ Bình Thủy 150 năm.",
    image: "https://images.unsplash.com/photo-1544644181-1484b3fdfc62?w=1200&auto=format&fit=crop&q=80",
    accent: "from-amber-500/80 to-yellow-600/90",
  },
  "Nha Trang": {
    name: "Nha Trang",
    badge: "🤿 Vịnh biển ngọc xứ Trầm Hương",
    tagline: "Bãi biển Trần Phú, VinWonders Hòn Tre, lặn san hô Hòn Mun, Tháp Bà Ponagar nghìn năm.",
    image: "https://images.unsplash.com/photo-1568605117036-5fe5e7bab0b7?w=1200&auto=format&fit=crop&q=80",
    accent: "from-cyan-500/80 to-teal-600/90",
  },
  "Hội An": {
    name: "Hội An",
    badge: "🏮 Đô thị cổ đèn lồng lung linh",
    tagline: "Phố cổ di sản thế giới UNESCO, Chùa Cầu, sông Hoài thả hoa đăng và làng gốm Thanh Hà.",
    image: "https://images.unsplash.com/photo-1552832230-c0197dd311b5?w=1200&auto=format&fit=crop&q=80",
    accent: "from-amber-500/80 to-red-600/90",
  },
  "Huế": {
    name: "Huế",
    badge: "👑 Cố đô trầm mặc sông Hương",
    tagline: "Hoàng Cung Đại Nội triều Nguyễn, chùa Thiên Mụ, lăng Khải Định, Tự Đức và ca Huế thuyền rồng.",
    image: "https://images.unsplash.com/photo-1568605117036-5fe5e7bab0b7?w=1200&auto=format&fit=crop&q=80",
    accent: "from-purple-600/80 to-violet-700/90",
  },
};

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
