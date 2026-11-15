import { PlaceCategory } from "@prisma/client";
import { NEW_CITIES_PLACES } from "./newCitiesPlacesData";

export interface SeedPlaceItem {
  name: string;
  category: PlaceCategory;
  city: string;
  address: string;
  latitude: number;
  longitude: number;
  priceLevel: number;
  avgPriceVnd: number;
  description: string;
  images: { url: string; caption?: string }[];
  openingHours: string;
  tags: string[];
  rating: number;
  avgDuration?: number;
  features?: Record<string, any>;
}

const BASE_PLACES: SeedPlaceItem[] = [
  // ==========================================
  // ĐÀ LẠT
  // ==========================================
  // ATTRACTION
  {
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
    rating: 4.6,
    avgDuration: 60,
    features: { parking: true, outdoorSeating: true, wheelchairAccessible: true }
  },
  {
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
      { url: "https://images.unsplash.com/photo-1544644181-1484b3fdfc62?w=1200&auto=format&fit=crop&q=80", caption: "Kiến trúc cổ kính của nhà ga Đà Lạt" },
      { url: "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=1200&auto=format&fit=crop&q=80", caption: "Đầu tàu hơi nước cổ điển" }
    ],
    openingHours: "07:30 - 17:00",
    tags: ["lịch sử", "kiến trúc pháp", "chụp ảnh", "cổ kính"],
    rating: 4.5,
    avgDuration: 75,
    features: { parking: true, photographyAllowed: true, restRooms: true }
  },
  {
    name: "Chùa Linh Phước (Chùa Ve Chai)",
    category: "ATTRACTION",
    city: "Đà Lạt",
    address: "Số 120 Tự Phước, Trại Mát, TP. Đà Lạt",
    latitude: 11.9442,
    longitude: 108.4988,
    priceLevel: 1,
    avgPriceVnd: 0,
    description: "Ngôi chùa nắm giữ nhiều kỷ lục Việt Nam được khảm tinh xảo bằng hàng triệu mảnh gốm sứ sành ve chai, nổi bật với tượng rồng dài 49 mét và đại hồng chung uy nghiêm.",
    images: [
      { url: "https://images.unsplash.com/photo-1568605117036-5fe5e7bab0b7?w=1200&auto=format&fit=crop&q=80", caption: "Nghệ thuật khảm sành sứ độc nhất vô nhị tại Chùa Ve Chai" },
      { url: "https://images.unsplash.com/photo-1528127269322-539801943592?w=1200&auto=format&fit=crop&q=80", caption: "Tòa tháp chuông 7 tầng linh thiêng" }
    ],
    openingHours: "07:00 - 17:30",
    tags: ["tâm linh", "chùa chiền", "kỷ lục", "nghệ thuật gốm", "miễn phí"],
    rating: 4.8,
    avgDuration: 90,
    features: { parking: true, quietArea: true }
  },
  {
    name: "Dinh 1 Bảo Đại (King Palace)",
    category: "ATTRACTION",
    city: "Đà Lạt",
    address: "Số 1 Trần Quang Diệu, Phường 10, TP. Đà Lạt",
    latitude: 11.9298,
    longitude: 108.4682,
    priceLevel: 2,
    avgPriceVnd: 90000,
    description: "Dinh thự xa hoa nằm giữa đồi thông xanh ngát, từng là nơi ở và làm việc của vua Bảo Đại - vị hoàng đế cuối cùng của triều Nguyễn, lưu giữ nét hoài cổ thời kỳ Pháp thuộc.",
    images: [
      { url: "https://images.unsplash.com/photo-1566073771259-6a8506099945?w=1200&auto=format&fit=crop&q=80", caption: "Toàn cảnh Dinh 1 nép mình bên rừng thông" }
    ],
    openingHours: "07:00 - 17:30",
    tags: ["lịch sử", "hoàng gia", "kiến trúc pháp", "rừng thông"],
    rating: 4.4,
    avgDuration: 90,
    features: { parking: true, gardens: true }
  },
  {
    name: "Hồ Tuyền Lâm & Thiền Viện Trúc Lâm",
    category: "ATTRACTION",
    city: "Đà Lạt",
    address: "Khu du lịch Hồ Tuyền Lâm, Phường 3, TP. Đà Lạt",
    latitude: 11.8995,
    longitude: 108.4357,
    priceLevel: 1,
    avgPriceVnd: 0,
    description: "Hồ nước ngọt tự nhiên lớn nhất Đà Lạt được bao bọc bởi những rặng thông nguyên sinh bạt ngàn, phía trên là thiền viện thanh tịnh soi bóng mặt hồ thơ mộng.",
    images: [
      { url: "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=1200&auto=format&fit=crop&q=80", caption: "Mặt hồ Tuyền Lâm tĩnh lặng giữa rừng thông xanh" }
    ],
    openingHours: "06:00 - 18:00",
    tags: ["thiên nhiên", "hồ nước", "tâm linh", "thanh bình", "hoàng hôn"],
    rating: 4.8,
    avgDuration: 120,
    features: { boatRental: true, scenicViews: true, parking: true }
  },

  // RESTAURANT / CAFE
  {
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
    rating: 4.6,
    avgDuration: 60,
    features: { takeAway: true, wifi: true }
  },
  {
    name: "Lẩu Bò Ba Toa Quán Gỗ",
    category: "RESTAURANT",
    city: "Đà Lạt",
    address: "1/29 Hoàng Diệu, Phường 5, TP. Đà Lạt",
    latitude: 11.9405,
    longitude: 108.4312,
    priceLevel: 2,
    avgPriceVnd: 220000,
    description: "Quán gỗ mộc mạc lâu đời bên bờ kênh, nổi danh với nồi lẩu bò ngập tràn thịt nạm, đuôi, gân bò mềm ngọt nước, chấm chao sa tế cay xé lưỡi cực kỳ hấp dẫn.",
    images: [
      { url: "https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=1200&auto=format&fit=crop&q=80", caption: "Hương vị lẩu bò đậm đà gia truyền quán gỗ Ba Toa" }
    ],
    openingHours: "10:00 - 22:00",
    tags: ["lẩu bò ba toa", "lâu đời", "đặc sản địa phương"],
    rating: 4.5,
    avgDuration: 60,
    features: { authenticLocal: true }
  },
  {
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
      { url: "https://images.unsplash.com/photo-1509042239860-f550ce710b93?w=1200&auto=format&fit=crop&q=80", caption: "Không gian thơ mộng giữa vườn cúc họa mi" },
      { url: "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=1200&auto=format&fit=crop&q=80", caption: "View ngắm thung lũng nhà lồng tuyệt đẹp về đêm" }
    ],
    openingHours: "07:00 - 21:30",
    tags: ["cà phê", "view thung lũng", "cúc họa mi", "sống ảo", "lãng mạn"],
    rating: 4.7,
    avgDuration: 90,
    features: { wifi: true, outdoorSeating: true, scenicViews: true, photographyAllowed: true }
  },
  {
    name: "Bánh Mì Xíu Mại Ri 79",
    category: "RESTAURANT",
    city: "Đà Lạt",
    address: "Số 1 Thông Thiên Học, Phường 2, TP. Đà Lạt",
    latitude: 11.9482,
    longitude: 108.4398,
    priceLevel: 1,
    avgPriceVnd: 35000,
    description: "Chén xíu mại nóng hổi béo bùi, nước súp ninh xương ngọt thanh điểm chút sa tế cay nhẹ, ăn kèm bánh mì nướng giòn rụm cho bữa sáng trọn vẹn tại Đà Lạt.",
    images: [
      { url: "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=1200&auto=format&fit=crop&q=80", caption: "Chén bánh mì xíu mại nghi ngút khói buổi sáng" }
    ],
    openingHours: "06:00 - 11:00",
    tags: ["ăn sáng", "bánh mì xíu mại", "giá rẻ", "đặc sản"],
    rating: 4.6,
    avgDuration: 40,
    features: { quickBite: true }
  },
  {
    name: "Bánh Tráng Nướng Dì Đinh",
    category: "RESTAURANT",
    city: "Đà Lạt",
    address: "Số 26 Hoàng Diệu, Phường 5, TP. Đà Lạt",
    latitude: 11.9412,
    longitude: 108.4328,
    priceLevel: 1,
    avgPriceVnd: 30000,
    description: "Được mệnh danh là 'Pizza Đà Lạt', bánh tráng nướng giòn rụm trên than hồng với trứng cút, phô mai dẻo béo, xúc xích, khô bò và tép khô cay mặn vừa miệng.",
    images: [
      { url: "https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?w=1200&auto=format&fit=crop&q=80", caption: "Bánh tráng nướng vàng ruộm thơm phức trên bếp than" }
    ],
    openingHours: "14:00 - 21:00",
    tags: ["ăn vặt", "bánh tráng nướng", "đường phố", "đêm"],
    rating: 4.6,
    avgDuration: 40,
    features: { authenticLocal: true }
  },
  {
    name: "Quán Chay Tuỳ Duyên",
    category: "RESTAURANT",
    city: "Đà Lạt",
    address: "Số 3 Phù Đổng Thiên Vương, Phường 8, TP. Đà Lạt",
    latitude: 11.9567,
    longitude: 108.4452,
    priceLevel: 1,
    avgPriceVnd: 45000,
    description: "Quán cơm chay thanh tịnh nổi tiếng Đà Lạt với đa dạng các món chay thơm ngon, cơm tự chọn, hủ tiếu chay, lẩu nấm chay bổ dưỡng trong không gian mộc mạc ấm cúng.",
    images: [
      { url: "https://images.unsplash.com/photo-1540420773420-3366772f4999?w=1200&auto=format&fit=crop&q=80", caption: "Món ăn chay thanh đạm tươi ngon tại Quán Chay Tuỳ Duyên" }
    ],
    openingHours: "07:00 - 20:30",
    tags: ["ẩm thực chay", "ăn chay", "cơm chay", "thanh tịnh", "bình dân"],
    rating: 4.7,
    avgDuration: 50,
    features: { takeAway: true, wifi: true }
  },
  {
    name: "Nhà Hàng Chay Hoa Sen",
    category: "RESTAURANT",
    city: "Đà Lạt",
    address: "Số 62 Phan Đình Phùng, Phường 1, TP. Đà Lạt",
    latitude: 11.9448,
    longitude: 108.4356,
    priceLevel: 2,
    avgPriceVnd: 75000,
    description: "Nhà hàng ẩm thực chay lâu năm tại trung tâm Đà Lạt, thực đơn phong phú từ lẩu nấm, gỏi ngó sen đến các món chay truyền thống tinh tế, không gian trang nhã.",
    images: [
      { url: "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=1200&auto=format&fit=crop&q=80", caption: "Không gian trang nhã và món chay đặc sắc tại Hoa Sen" }
    ],
    openingHours: "06:30 - 21:00",
    tags: ["ẩm thực chay", "nhà hàng chay", "lẩu chay", "hoa sen", "tinh tế"],
    rating: 4.6,
    avgDuration: 60,
    features: { takeAway: true, wifi: true }
  },

  // HOTEL
  {
    name: "Ana Mandara Villas Dalat Resort & Spa",
    category: "HOTEL",
    city: "Đà Lạt",
    address: "Đường Lê Lai, Phường 5, TP. Đà Lạt",
    latitude: 11.9429,
    longitude: 108.4237,
    priceLevel: 4,
    avgPriceVnd: 2800000,
    description: "Quần thể biệt thự cổ thời Pháp thuộc ẩn mình giữa rừng thông cổ thụ xanh mát, sở hữu lò sưởi ấm cúng, hồ bơi nước ấm ngoài trời và dịch vụ chuẩn 5 sao quý phái.",
    images: [
      { url: "https://images.unsplash.com/photo-1582719508461-905c673771fd?w=1200&auto=format&fit=crop&q=80", caption: "Khu biệt thự Pháp cổ điển thơ mộng tại Ana Mandara" },
      { url: "https://images.unsplash.com/photo-1566073771259-6a8506099945?w=1200&auto=format&fit=crop&q=80", caption: "Hồ bơi nước ấm ngoài trời nhìn ra rừng thông" }
    ],
    openingHours: "Mở cả ngày",
    tags: ["resort 5 sao", "biệt thự pháp", "nghỉ dưỡng", "lãng mạn", "rừng thông"],
    rating: 4.8,
    features: { wifi: true, pool: true, spa: true, restaurant: true, parking: true, roomService: true }
  },
  {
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
    features: { wifi: true, gym: true, bar: true, parking: true, elevator: true }
  },
  {
    name: "Homestay Rừng Thông Đà Lạt",
    category: "HOTEL",
    city: "Đà Lạt",
    address: "Đường Khe Sanh, Phường 10, TP. Đà Lạt",
    latitude: 11.9301,
    longitude: 108.4611,
    priceLevel: 1,
    avgPriceVnd: 550000,
    description: "Căn homestay gỗ xinh xắn nép mình bên triền dốc ngập tràn sắc hoa và thông reo, không gian tĩnh lặng, cực kỳ thích hợp cho các cặp đôi hoặc nhóm bạn trẻ thích 'chill'.",
    images: [
      { url: "https://images.unsplash.com/photo-1520250497591-112f2f40a3f4?w=1200&auto=format&fit=crop&q=80", caption: "Homestay gỗ ấm cúng ngắm bình minh đồi thông" }
    ],
    openingHours: "Mở cả ngày",
    tags: ["homestay", "rừng thông", "view đồi", "giá tốt", "ấm cúng"],
    rating: 4.7,
    features: { wifi: true, bbq: true, kitchen: true, scenicViews: true }
  },

  // ACTIVITY
  {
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
    avgDuration: 120,
    features: { ticketsOnSite: true, guides: true, parking: true }
  },
  {
    name: "Săn Mây Đồi Đa Phú & Cắm Trại",
    category: "ACTIVITY",
    city: "Đà Lạt",
    address: "Phường 7, TP. Đà Lạt (gần đồi radar Ankroet)",
    latitude: 11.9835,
    longitude: 108.4121,
    priceLevel: 1,
    avgPriceVnd: 0,
    description: "Điểm săn biển mây bồng bềnh lúc bình minh đẹp nhất Đà Lạt. Du khách có thể tự dựng lều cắm trại qua đêm đón sương sớm và ngắm dải ngân hà huyền ảo.",
    images: [
      { url: "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=1200&auto=format&fit=crop&q=80", caption: "Biển mây sớm cuồn cuộn tràn qua sườn đồi Đa Phú" }
    ],
    openingHours: "Mở cả ngày",
    tags: ["săn mây", "bình minh", "cắm trại", "thiên nhiên", "nhiếp ảnh"],
    rating: 4.8,
    avgDuration: 180,
    features: { freeEntrance: true, natureTrail: true }
  },
  {
    name: "Chèo Thuyền SUP Hồ Tuyền Lâm",
    category: "ACTIVITY",
    city: "Đà Lạt",
    address: "Bến thuyền Khu du lịch Nam Hồ, Phường 4, TP. Đà Lạt",
    latitude: 11.8955,
    longitude: 108.4285,
    priceLevel: 2,
    avgPriceVnd: 350000,
    description: "Lướt mái chèo SUP trên mặt nước phẳng lặng của hồ Tuyền Lâm sớm mai mờ sương hoặc chiều tà hoàng hôn, đi xuyên qua những rặng phong lá đỏ tuyệt mỹ.",
    images: [
      { url: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=1200&auto=format&fit=crop&q=80", caption: "Chèo SUP nhẹ nhàng đón sương sớm trên mặt hồ Tuyền Lâm" }
    ],
    openingHours: "06:00 - 17:00",
    tags: ["chèo sup", "thể thao nước", "hoàng hôn", "hồ tuyền lâm"],
    rating: 4.8,
    avgDuration: 150,
    features: { lifeJackets: true, instructors: true }
  },

  // ==========================================
  // ĐÀ NẴNG
  // ==========================================
  // ATTRACTION
  {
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
    avgDuration: 60,
    features: { walkingStreet: true, riverView: true }
  },
  {
    name: "Bán Đảo Sơn Trà & Chùa Linh Ứng",
    category: "ATTRACTION",
    city: "Đà Nẵng",
    address: "Hoàng Sa, Thọ Quang, Sơn Trà, TP. Đà Nẵng",
    latitude: 16.1001,
    longitude: 108.2778,
    priceLevel: 1,
    avgPriceVnd: 0,
    description: "Lá phổi xanh của Đà Nẵng với cung đường ven biển tuyệt đẹp, nơi tọa lạc tượng Phật Bà Quan Âm cao 67 mét sừng sững hướng ra biển khơi che chở sóng gió cho ngư dân.",
    images: [
      { url: "https://images.unsplash.com/photo-1583417319070-4a69db38a482?w=1200&auto=format&fit=crop&q=80", caption: "Tượng Phật Quan Âm khổng lồ nhìn xuống vịnh Đà Nẵng" }
    ],
    openingHours: "06:30 - 18:30",
    tags: ["tâm linh", "bán đảo sơn trà", "view toàn cảnh", "phật bà", "miễn phí"],
    rating: 4.8,
    avgDuration: 120,
    features: { parking: true, panoramicViews: true }
  },
  {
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
    rating: 4.7,
    avgDuration: 120,
    features: { lifeGuards: true, publicShowers: true, waterSports: true }
  },
  {
    name: "Danh Thắng Ngũ Hành Sơn",
    category: "ATTRACTION",
    city: "Đà Nẵng",
    address: "Số 81 Huyền Trân Công Chúa, Hòa Hải, Ngũ Hành Sơn, Đà Nẵng",
    latitude: 16.0048,
    longitude: 108.2635,
    priceLevel: 1,
    avgPriceVnd: 40000,
    description: "Quần thể 5 ngọn núi đá vôi mang tên Kim - Mộc - Thủy - Hỏa - Thổ kỳ bí, ẩn chứa nhiều hang động huyền ảo (Động Huyền Không, Động Tàng Chơn) và các ngôi cổ tự linh thiêng.",
    images: [
      { url: "https://images.unsplash.com/photo-1528127269322-539801943592?w=1200&auto=format&fit=crop&q=80", caption: "Ánh sáng chiếu rọi huyền ảo vào lòng Động Huyền Không" }
    ],
    openingHours: "07:00 - 17:30",
    tags: ["hang động", "tâm linh", "núi non", "di sản"],
    rating: 4.6,
    avgDuration: 120,
    features: { elevatorAvailable: true, souvenirs: true }
  },

  // RESTAURANT
  {
    name: "Bánh Tráng Cuốn Thịt Heo Quán Trần",
    category: "RESTAURANT",
    city: "Đà Nẵng",
    address: "Số 4 Lê Duẩn, Hải Châu, TP. Đà Nẵng",
    latitude: 16.0712,
    longitude: 108.2215,
    priceLevel: 2,
    avgPriceVnd: 140000,
    description: "Thịt heo hai đầu da luộc cắt lát mỏng tang, cuộn chặt cùng bánh tráng phơi sương, rau sống rừng tươi giòn và chén mắm nêm đậm đà thơm nức danh xứ Quảng.",
    images: [
      { url: "https://images.unsplash.com/photo-1540420773420-3366772f4999?w=1200&auto=format&fit=crop&q=80", caption: "Đĩa thịt heo hai đầu da cùng mẹt rau rừng đầy đặn" }
    ],
    openingHours: "09:00 - 22:00",
    tags: ["đặc sản đà nẵng", "bánh tráng cuốn", "mắm nêm", "ẩm thực miền trung"],
    rating: 4.6,
    avgDuration: 60,
    features: { airConditioning: true, cleanSpace: true, wifi: true }
  },
  {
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
    rating: 4.6,
    avgDuration: 75,
    features: { outdoorSeating: true, authenticLocal: true }
  },
  {
    name: "Mì Quảng Bà Mua",
    category: "RESTAURANT",
    city: "Đà Nẵng",
    address: "19-21 Trần Bình Trọng, Hải Châu, TP. Đà Nẵng",
    latitude: 16.0645,
    longitude: 108.2195,
    priceLevel: 1,
    avgPriceVnd: 55000,
    description: "Tô mì Quảng gia truyền với sợi mì vàng óng dai mềm, tôm rim đậm vị, sườn non ninh nhừ ăn kèm bánh tráng mè nướng giòn và đĩa rau bắp chuối tươi mát.",
    images: [
      { url: "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=1200&auto=format&fit=crop&q=80", caption: "Tô mì Quảng tôm sườn vàng ươm đầy hấp dẫn" }
    ],
    openingHours: "06:30 - 21:30",
    tags: ["mì quảng", "đặc sản", "bình dân", "ăn sáng"],
    rating: 4.5,
    avgDuration: 45,
    features: { quickService: true, airConditioning: true }
  },
  {
    name: "Bánh Xèo Bà Dưỡng",
    category: "RESTAURANT",
    city: "Đà Nẵng",
    address: "K280/23 Hoàng Diệu, Bình Hiên, Hải Châu, TP. Đà Nẵng",
    latitude: 16.0605,
    longitude: 108.2158,
    priceLevel: 1,
    avgPriceVnd: 65000,
    description: "Quán bánh xèo nức tiếng lâu năm nép mình trong con ngõ nhỏ. Vỏ bánh đổ trên khuôn gang vàng giòn, nhân tôm thịt đầy đặn, nước chấm gan heo béo bùi độc chiêu.",
    images: [
      { url: "https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?w=1200&auto=format&fit=crop&q=80", caption: "Đĩa bánh xèo giòn rụm cùng nước chấm gan đậu phộng" }
    ],
    openingHours: "09:30 - 21:30",
    tags: ["bánh xèo", "nem lụi", "truyền thống", "lâu đời"],
    rating: 4.6,
    avgDuration: 45,
    features: { authenticLocal: true }
  },

  // HOTEL
  {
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
    features: { wifi: true, pool: true, gym: true, spa: true, parking: true, seaView: true }
  },
  {
    name: "InterContinental Danang Sun Peninsula Resort",
    category: "HOTEL",
    city: "Đà Nẵng",
    address: "Bãi Bắc, Bán đảo Sơn Trà, TP. Đà Nẵng",
    latitude: 16.1215,
    longitude: 108.3102,
    priceLevel: 4,
    avgPriceVnd: 9500000,
    description: "Khu nghỉ dưỡng kiệt tác bên sườn núi Sơn Trà do kiến trúc sư Bill Bensley thiết kế, từng nhiều lần đạt giải thưởng khu nghỉ dưỡng sang trọng bậc nhất thế giới.",
    images: [
      { url: "https://images.unsplash.com/photo-1582719508461-905c673771fd?w=1200&auto=format&fit=crop&q=80", caption: "Tuyệt tác nghỉ dưỡng biệt lập bên bờ vịnh riêng tư" }
    ],
    openingHours: "Mở cả ngày",
    tags: ["luxury", "resort 5 sao", "sơn trà", "view biển riêng", "đẳng cấp thế giới"],
    rating: 4.9,
    features: { privateBeach: true, infinityPool: true, fineDining: true, spa: true }
  },

  // ACTIVITY
  {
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
    avgDuration: 300,
    features: { cableCar: true, themePark: true, restaurants: true }
  },
  {
    name: "Du Thuyền Sông Hàn Ngắm Cầu Rồng",
    category: "ACTIVITY",
    city: "Đà Nẵng",
    address: "Bến du thuyền sông Hàn, Số 34 Bạch Đằng, Hải Châu, Đà Nẵng",
    latitude: 16.0718,
    longitude: 108.2255,
    priceLevel: 2,
    avgPriceVnd: 160000,
    description: "Hành trình 60 phút lướt nhẹ trên dòng sông Hàn về đêm, ngắm nhìn vẻ đẹp lung linh của tứ đại mỹ cầu Đà Nẵng và chiêm ngưỡng cầu Rồng phun lửa ngay tầm mắt.",
    images: [
      { url: "https://images.unsplash.com/photo-1569154941061-e231b4725ef1?w=1200&auto=format&fit=crop&q=80", caption: "Du thuyền rực rỡ sắc màu lướt sóng ngắm sông Hàn" }
    ],
    openingHours: "18:00 - 22:30",
    tags: ["du thuyền", "sông hàn", "về đêm", "ngắm cảnh"],
    rating: 4.7,
    avgDuration: 60,
    features: { liveMusic: true, drinkIncluded: true }
  },

  // ==========================================
  // HỘI AN
  // ==========================================
  // ATTRACTION
  {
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
      { url: "https://images.unsplash.com/photo-1552832230-c0197dd311b5?w=1200&auto=format&fit=crop&q=80", caption: "Đêm phố cổ Hội An huyền ảo với hàng ngàn ánh đèn lồng" },
      { url: "https://images.unsplash.com/photo-1528127269322-539801943592?w=1200&auto=format&fit=crop&q=80", caption: "Góc phố cổ ngập tràn hoa giấy và nhà mái ngói rêu phong" }
    ],
    openingHours: "Mở cả ngày",
    tags: ["unesco", "di sản thế giới", "đèn lồng", "phố cổ", "nhà cổ"],
    rating: 4.9,
    avgDuration: 180,
    features: { pedestrianOnly: true, photographyAllowed: true }
  },
  {
    name: "Chùa Cầu Nhật Bản",
    category: "ATTRACTION",
    city: "Hội An",
    address: "Nguyễn Thị Minh Khai, Minh An, TP. Hội An",
    latitude: 15.8766,
    longitude: 108.3252,
    priceLevel: 1,
    avgPriceVnd: 0,
    description: "Công trình kiến trúc độc đáo hơn 400 năm tuổi do các thương nhân Nhật Bản xây dựng thế kỷ 17, là biểu tượng vô giá in trên tờ tiền polymer 20.000 VNĐ.",
    images: [
      { url: "https://images.unsplash.com/photo-1570789210967-2cac24afeb00?w=1200&auto=format&fit=crop&q=80", caption: "Kiến trúc mái ngói cong cổ kính của Chùa Cầu" }
    ],
    openingHours: "Mở cả ngày",
    tags: ["chùa cầu", "biểu tượng", "di tích lịch sử", "kiến trúc nhật bản"],
    rating: 4.7,
    avgDuration: 45,
    features: { culturalHeritage: true }
  },
  {
    name: "Bãi Biển An Bàng",
    category: "ATTRACTION",
    city: "Hội An",
    address: "Đường Hai Bà Trưng, Cẩm An, TP. Hội An",
    latitude: 15.9056,
    longitude: 108.3372,
    priceLevel: 1,
    avgPriceVnd: 0,
    description: "Bãi biển yên bình từng lọt top 50 bãi biển hoang sơ đẹp nhất thế giới của CNN, nổi bật với làn nước biển trong xanh, bãi tắm thoải và các quán bar ven biển phong cách mộc mạc.",
    images: [
      { url: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=1200&auto=format&fit=crop&q=80", caption: "Bờ biển An Bàng hoang sơ lãng mạn" }
    ],
    openingHours: "Mở cả ngày",
    tags: ["bãi biển", "an bàng", "chill", "tắm biển", "hoàng hôn"],
    rating: 4.6,
    avgDuration: 120,
    features: { beachBars: true, deckChairs: true }
  },

  // RESTAURANT
  {
    name: "Cơm Gà Bà Buội",
    category: "RESTAURANT",
    city: "Hội An",
    address: "Số 22 Phan Chu Trinh, Minh An, TP. Hội An",
    latitude: 15.8767,
    longitude: 108.3276,
    priceLevel: 1,
    avgPriceVnd: 60000,
    description: "Quán cơm gà gia truyền từ những năm 1950. Hạt cơm nấu nước luộc gà vàng ươm thơm dẻo, thịt gà ta xé phay bóp rau răm hành tây thấm tháp, chấm nước mắm gừng ớt cay nồng.",
    images: [
      { url: "https://images.unsplash.com/photo-1540420773420-3366772f4999?w=1200&auto=format&fit=crop&q=80", caption: "Dĩa cơm gà vàng óng nức tiếng phố Hội" }
    ],
    openingHours: "10:30 - 20:30",
    tags: ["cơm gà", "bà buội", "đặc sản hội an", "gia truyền"],
    rating: 4.6,
    avgDuration: 45,
    features: { authenticLocal: true }
  },
  {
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
    rating: 4.6,
    avgDuration: 30,
    features: { quickService: true, takeAway: true }
  },
  {
    name: "Cao Lầu Bá Lễ",
    category: "RESTAURANT",
    city: "Hội An",
    address: "49/3 Trần Hưng Đạo, Sơn Phong, TP. Hội An",
    latitude: 15.8778,
    longitude: 108.3298,
    priceLevel: 1,
    avgPriceVnd: 45000,
    description: "Sợi mì cao lầu màu vàng tro truyền thống ngâm tro củi cù lao Chàm và nước giếng cổ Bá Lễ, ăn cùng thịt xá xíu thơm ngọt, da heo chiên giòn rụm và rau sống Trà Quế.",
    images: [
      { url: "https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=1200&auto=format&fit=crop&q=80", caption: "Tô cao lầu chuẩn vị truyền thống nước giếng Bá Lễ" }
    ],
    openingHours: "08:00 - 21:00",
    tags: ["cao lầu", "giếng bá lễ", "đặc sản", "truyền thống"],
    rating: 4.7,
    avgDuration: 45,
    features: { authenticLocal: true }
  },
  {
    name: "Trà Thảo Mộc Nước Mót Hội An",
    category: "RESTAURANT",
    city: "Hội An",
    address: "150 Trần Phú, Minh An, TP. Hội An",
    latitude: 15.8771,
    longitude: 108.3270,
    priceLevel: 1,
    avgPriceVnd: 20000,
    description: "Ly trà thảo mộc thơm mát làm từ sen, quế, hồi, chanh, sả giúp thanh lọc cơ thể, trang trí bằng một cánh sen hồng và lá trà xanh tao nhã, đặc sản check-in số một Hội An.",
    images: [
      { url: "https://images.unsplash.com/photo-1509042239860-f550ce710b93?w=1200&auto=format&fit=crop&q=80", caption: "Cốc trà Mót cánh sen hồng thanh tao giữa phố cổ" }
    ],
    openingHours: "08:00 - 22:00",
    tags: ["trà mót", "giải khát", "check-in", "phố cổ"],
    rating: 4.8,
    avgDuration: 20,
    features: { takeAway: true }
  },

  // HOTEL
  {
    name: "Anantara Hoi An Resort",
    category: "HOTEL",
    city: "Hội An",
    address: "Số 1 Đường 1 Tháng 8, Cẩm Châu, TP. Hội An",
    latitude: 15.8730,
    longitude: 108.3300,
    priceLevel: 4,
    avgPriceVnd: 4200000,
    description: "Khu nghỉ dưỡng 5 sao ven sông Hoài thơ mộng với kiến trúc Pháp thuộc pha trộn phong cách Hà Lan truyền thống, hồ bơi ngoài trời xanh mát và chỉ cách phố cổ vài bước chân.",
    images: [
      { url: "https://images.unsplash.com/photo-1566073771259-6a8506099945?w=1200&auto=format&fit=crop&q=80", caption: "Khu nghỉ dưỡng Anantara bên bờ sông Hoài tĩnh lặng" }
    ],
    openingHours: "Mở cả ngày",
    tags: ["resort 5 sao", "ven sông hoài", "anantara", "spa", "hồ bơi"],
    rating: 4.8,
    features: { wifi: true, pool: true, spa: true, riverView: true, bicycleRental: true }
  },
  {
    name: "Little Riverside Hoi An A Luxury Hotel & Spa",
    category: "HOTEL",
    city: "Hội An",
    address: "09 Phan Bội Châu, Cẩm Châu, TP. Hội An",
    latitude: 15.8738,
    longitude: 108.3330,
    priceLevel: 3,
    avgPriceVnd: 2200000,
    description: "Khách sạn boutique sang trọng tọa lạc bên bờ sông thanh bình, nổi tiếng với hồ bơi vô cực trên tầng thượng ngắm hoàng hôn rực rỡ và dịch vụ mến khách.",
    images: [
      { url: "https://images.unsplash.com/photo-1571003123894-1f0594d2b5d9?w=1200&auto=format&fit=crop&q=80", caption: "Hồ bơi vô cực ngắm hoàng hôn sông Hoài" }
    ],
    openingHours: "Mở cả ngày",
    tags: ["boutique", "ven sông", "hồ bơi vô cực", "4 sao cao cấp"],
    rating: 4.7,
    features: { wifi: true, rooftopPool: true, spa: true, freeBicycles: true }
  },

  // ACTIVITY
  {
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
    avgDuration: 30,
    features: { lifeJackets: true, lanternIncluded: true }
  },
  {
    name: "Trải Nghiệm Chèo Thúng Rừng Dừa Bảy Mẫu Cẩm Thanh",
    category: "ACTIVITY",
    city: "Hội An",
    address: "Thôn Vạn Lăng, Xã Cẩm Thanh, TP. Hội An",
    latitude: 15.9160,
    longitude: 108.3480,
    priceLevel: 2,
    avgPriceVnd: 150000,
    description: "Ngồi thuyền thúng tròn len lỏi qua những rặng dừa nước bạt ngàn xanh mướt như miền Tây Nam Bộ, xem biểu diễn múa thúng xoay vòng ngoạn mục và câu cua đá vui nhộn.",
    images: [
      { url: "https://images.unsplash.com/photo-1518684079-3c830dcef090?w=1200&auto=format&fit=crop&q=80", caption: "Thuyền thúng lướt qua rặng dừa nước Cẩm Thanh" }
    ],
    openingHours: "07:00 - 18:00",
    tags: ["thuyền thúng", "rừng dừa bảy mẫu", "cẩm thanh", "vui nhộn", "trải nghiệm"],
    rating: 4.7,
    avgDuration: 90,
    features: { boatTour: true, guide: true }
  },
  {
    name: "Làng Rau Trà Quế - Học Nấu Ăn & Làm Nông",
    category: "ACTIVITY",
    city: "Hội An",
    address: "Thôn Trà Quế, Xã Cẩm Hà, TP. Hội An",
    latitude: 15.8830,
    longitude: 108.3320,
    priceLevel: 2,
    avgPriceVnd: 250000,
    description: "Hóa thân thành nông dân thực thụ: cuốc đất, gieo hạt, tưới rau bằng gáo tre tại làng rau truyền thống hơn 300 năm tuổi, sau đó học làm món bánh xèo và tôm hữu xứ Quảng.",
    images: [
      { url: "https://images.unsplash.com/photo-1528127269322-539801943592?w=1200&auto=format&fit=crop&q=80", caption: "Cánh đồng rau xanh mướt ngát hương thảo mộc tại Trà Quế" }
    ],
    openingHours: "07:30 - 17:30",
    tags: ["làng rau trà quế", "làm nông", "học nấu ăn", "văn hóa", "trải nghiệm xanh"],
    rating: 4.8,
    avgDuration: 150,
    features: { cookingClass: true, organicFarming: true }
  },

  // ==========================================
  // HUẾ
  // ==========================================
  // ATTRACTION
  {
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
    avgDuration: 180,
    features: { audioGuide: true, guidedTours: true, parking: true }
  },
  {
    name: "Chùa Thiên Mụ",
    category: "ATTRACTION",
    city: "Huế",
    address: "Đồi Hà Khê, Kim Long, TP. Huế",
    latitude: 16.4528,
    longitude: 107.5452,
    priceLevel: 1,
    avgPriceVnd: 0,
    description: "Ngôi chùa cổ nhất đất cố đô được chúa Nguyễn Hoàng khởi lập năm 1601, nổi bật với tháp Phước Duyên 7 tầng hình bát giác soi bóng xuống dòng sông Hương êm đềm.",
    images: [
      { url: "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=1200&auto=format&fit=crop&q=80", caption: "Tháp Phước Duyên uy nghiêm bên dòng sông Hương thơ mộng" }
    ],
    openingHours: "07:00 - 18:00",
    tags: ["tâm linh", "chùa thiên mụ", "sông hương", "cổ kính", "miễn phí"],
    rating: 4.8,
    avgDuration: 60,
    features: { scenicRiverView: true }
  },
  {
    name: "Lăng Vua Khải Định (Ứng Lăng)",
    category: "ATTRACTION",
    city: "Huế",
    address: "Xã Thủy Bằng, Thị xã Hương Thủy, Tỉnh Thừa Thiên Huế",
    latitude: 16.3989,
    longitude: 107.5905,
    priceLevel: 2,
    avgPriceVnd: 150000,
    description: "Đỉnh cao của nghệ thuật khảm sành sứ và thủy tinh độc nhất vô nhị, giao thoa hoàn hảo giữa kiến trúc cổ điển phương Tây và nghệ thuật cung đình phương Đông.",
    images: [
      { url: "https://images.unsplash.com/photo-1568605117036-5fe5e7bab0b7?w=1200&auto=format&fit=crop&q=80", caption: "Cung Thiên Định nguy nga lộng lẫy bằng nghệ thuật khảm sứ sành" }
    ],
    openingHours: "07:00 - 17:30",
    tags: ["lăng khải định", "nghệ thuật khảm sứ", "kiến trúc á âu", "lịch sử"],
    rating: 4.8,
    avgDuration: 90,
    features: { culturalHeritage: true }
  },

  // RESTAURANT
  {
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
    avgDuration: 45,
    features: { authenticLocal: true }
  },
  {
    name: "Bánh Bèo - Nậm - Lọc Quán Bà Đỏ",
    category: "RESTAURANT",
    city: "Huế",
    address: "Số 8 Nguyễn Bỉnh Khiêm, Phú Cát, TP. Huế",
    latitude: 16.4735,
    longitude: 107.5898,
    priceLevel: 1,
    avgPriceVnd: 70000,
    description: "Thiên đường bánh Huế truyền thống: bánh bèo chén tôm cháy giòn rụm, bánh nậm bột gạo mềm mịn thơm lá chuối và bánh bột lọc tôm thịt trong veo chấm mắm ớt cay xé.",
    images: [
      { url: "https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=1200&auto=format&fit=crop&q=80", caption: "Khay bánh bèo nậm lọc chuẩn vị cố đô" }
    ],
    openingHours: "08:00 - 21:00",
    tags: ["bánh huế", "bánh bèo", "bánh nậm", "bánh lọc", "bà đỏ"],
    rating: 4.6,
    avgDuration: 45,
    features: { authenticLocal: true, airConditioning: true }
  },

  // HOTEL
  {
    name: "Khách Sạn Silk Path Grand Hue Hotel",
    category: "HOTEL",
    city: "Huế",
    address: "Số 2 Lê Lợi, Vĩnh Ninh, TP. Huế",
    latitude: 16.4632,
    longitude: 107.5878,
    priceLevel: 4,
    avgPriceVnd: 2400000,
    description: "Khách sạn 5 sao mang vẻ đẹp quý tộc hoàng gia kết hợp phong cách Đông Dương trang nhã, hồ bơi ngoài trời nhìn ra sông An Cựu thơ mộng và ẩm thực cung đình cao cấp.",
    images: [
      { url: "https://images.unsplash.com/photo-1566073771259-6a8506099945?w=1200&auto=format&fit=crop&q=80", caption: "Không gian quý tộc hoàng gia tại Silk Path Grand Hue" }
    ],
    openingHours: "Mở cả ngày",
    tags: ["5 sao", "sang trọng", "hoàng gia", "trung tâm", "silk path"],
    rating: 4.8,
    features: { wifi: true, pool: true, spa: true, gym: true, fineDining: true }
  },

  // ACTIVITY
  {
    name: "Du Thuyền Thuyền Rồng Nghe Ca Huế Sông Hương",
    category: "ACTIVITY",
    city: "Huế",
    address: "Bến thuyền Tòa Khâm, 49 Lê Lợi, TP. Huế",
    latitude: 16.4678,
    longitude: 107.5925,
    priceLevel: 2,
    avgPriceVnd: 120000,
    description: "Trải nghiệm văn hóa phi vật thể đặc sắc: lênh đênh trên thuyền rồng ngắm cầu Trường Tiền đổi màu trong đêm, thưởng thức những điệu Ca Huế mượt mà và thả hoa đăng trên sông Hương.",
    images: [
      { url: "https://images.unsplash.com/photo-1552832230-c0197dd311b5?w=1200&auto=format&fit=crop&q=80", caption: "Thuyền rồng lộng lẫy nghe ca Huế trên sông Hương về đêm" }
    ],
    openingHours: "19:00 - 21:30",
    tags: ["ca huế", "thuyền rồng", "sông hương", "văn hóa", "cầu trường tiền"],
    rating: 4.6,
    avgDuration: 60,
    features: { culturalPerformance: true, lanternFloating: true }
  },

  // ==========================================
  // HÀ NỘI
  // ==========================================
  // ATTRACTION
  {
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
    avgDuration: 90,
    features: { walkingArea: true, historicMonument: true }
  },
  {
    name: "Văn Miếu - Quốc Tử Giám",
    category: "ATTRACTION",
    city: "Hà Nội",
    address: "58 Quốc Tử Giám, Văn Miếu, Đống Đa, Hà Nội",
    latitude: 21.0293,
    longitude: 105.8360,
    priceLevel: 1,
    avgPriceVnd: 70000,
    description: "Trường đại học đầu tiên của Việt Nam, xây dựng từ năm 1070 thời vua Lý Thánh Tông. Nơi lưu giữ 82 bia Tiến sĩ vinh danh truyền thống hiếu học ngàn đời của dân tộc.",
    images: [
      { url: "https://images.unsplash.com/photo-1564507592333-c60657eea523?w=1200&auto=format&fit=crop&q=80", caption: "Khuê Văn Các biểu tượng tri thức của thủ đô" }
    ],
    openingHours: "08:00 - 17:30",
    tags: ["văn miếu", "quốc tử giám", "khuê văn các", "bia tiến sĩ", "lịch sử"],
    rating: 4.9,
    avgDuration: 90,
    features: { culturalHeritage: true, audioGuide: true }
  },
  {
    name: "Lăng Chủ Tịch Hồ Chí Minh & Chùa Một Cột",
    category: "ATTRACTION",
    city: "Hà Nội",
    address: "Số 2 Hùng Vương, Điện Bàn, Ba Đình, Hà Nội",
    latitude: 21.0368,
    longitude: 105.8347,
    priceLevel: 1,
    avgPriceVnd: 0,
    description: "Nơi an nghỉ vĩnh hằng của Chủ tịch Hồ Chí Minh vĩ đại tại Quảng trường Ba Đình lịch sử, bên cạnh là Nhà sàn Bác Hồ thanh bạch và Chùa Một Cột hình đóa sen độc đáo.",
    images: [
      { url: "https://images.unsplash.com/photo-1544644181-1484b3fdfc62?w=1200&auto=format&fit=crop&q=80", caption: "Lăng Bác trang nghiêm giữa Quảng trường Ba Đình lịch sử" }
    ],
    openingHours: "07:30 - 11:00 (Sáng T3, T4, T5, T7, CN)",
    tags: ["lăng bác", "quảng trường ba đình", "chùa một cột", "lịch sử dân tộc"],
    rating: 4.9,
    avgDuration: 120,
    features: { freeEntrance: true, solemnArea: true }
  },

  // RESTAURANT
  {
    name: "Phở Gia Truyền Bát Đàn",
    category: "RESTAURANT",
    city: "Hà Nội",
    address: "49 Bát Đàn, Hàng Gai, Hoàn Kiếm, Hà Nội",
    latitude: 21.0335,
    longitude: 105.8475,
    priceLevel: 1,
    avgPriceVnd: 60000,
    description: "Quán phở bò cổ truyền nổi tiếng với nét văn hóa xếp hàng bưng bê. Nước dùng hầm xương tủy nguyên chất không mì chính, thịt bò tươi thái mỏng mềm ngọt và hành hoa thơm nồng.",
    images: [
      { url: "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=1200&auto=format&fit=crop&q=80", caption: "Bát phở bò Bát Đàn nóng hổi nước dùng trong veo ngọt lịm" }
    ],
    openingHours: "06:00 - 10:00 & 18:00 - 20:30",
    tags: ["phở bát đàn", "phở bò", "truyền thống", "phố cổ hà nội"],
    rating: 4.6,
    avgDuration: 40,
    features: { authenticLocal: true }
  },
  {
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
    avgDuration: 45,
    features: { historicCafe: true }
  },
  {
    name: "Bún Chả Hương Liên (Bún Chả Obama)",
    category: "RESTAURANT",
    city: "Hà Nội",
    address: "24 Lê Văn Hưu, Phan Chu Trinh, Hai Bà Trưng, Hà Nội",
    latitude: 21.0185,
    longitude: 105.8532,
    priceLevel: 1,
    avgPriceVnd: 75000,
    description: "Nơi cựu Tổng thống Mỹ Barack Obama và đầu bếp Anthony Bourdain từng thưởng thức bữa tối năm 2016. Chả miếng và chả băm nướng than hoa thơm lừng chấm nước mắm chua ngọt ấm nóng.",
    images: [
      { url: "https://images.unsplash.com/photo-1540420773420-3366772f4999?w=1200&auto=format&fit=crop&q=80", caption: "Suất bún chả nướng thơm lừng trứ danh" }
    ],
    openingHours: "08:00 - 20:30",
    tags: ["bún chả obama", "bún chả hương liên", "ẩm thực hà nội"],
    rating: 4.5,
    avgDuration: 45,
    features: { airConditioning: true }
  },

  // HOTEL
  {
    name: "Apricot Hotel Hanoi",
    category: "HOTEL",
    city: "Hà Nội",
    address: "136 Hàng Trống, Hoàn Kiếm, Hà Nội",
    latitude: 21.0298,
    longitude: 105.8518,
    priceLevel: 4,
    avgPriceVnd: 3800000,
    description: "Khách sạn nghệ thuật 5 sao đối diện trực tiếp hồ Hoàn Kiếm, trưng bày hơn 600 tác phẩm hội họa nguyên bản của các bậc thầy mỹ thuật Việt Nam và hồ bơi tầng thượng ngoạn mục.",
    images: [
      { url: "https://images.unsplash.com/photo-1566073771259-6a8506099945?w=1200&auto=format&fit=crop&q=80", caption: "Khách sạn nghệ thuật Apricot nhìn thẳng ra hồ Hoàn Kiếm" }
    ],
    openingHours: "Mở cả ngày",
    tags: ["5 sao", "view hồ gươm", "nghệ thuật", "hồ bơi tầng thượng"],
    rating: 4.8,
    features: { wifi: true, pool: true, artGallery: true, restaurant: true, spa: true }
  },

  // ACTIVITY
  {
    name: "Thưởng Thức Múa Rối Nước Thăng Long",
    category: "ACTIVITY",
    city: "Hà Nội",
    address: "57B Đinh Tiên Hoàng, Hàng Bạc, Hoàn Kiếm, Hà Nội",
    latitude: 21.0315,
    longitude: 105.8535,
    priceLevel: 2,
    avgPriceVnd: 150000,
    description: "Nghệ thuật sân khấu dân gian độc đáo của nền văn minh lúa nước sông Hồng nghìn năm. Các chú tễu và nhân vật rối gỗ biểu diễn sinh động trên mặt nước trong tiếng nhạc chèo rộn rã.",
    images: [
      { url: "https://images.unsplash.com/photo-1518684079-3c830dcef090?w=1200&auto=format&fit=crop&q=80", caption: "Sân khấu múa rối nước dân gian Thăng Long rộn ràng tiếng trống" }
    ],
    openingHours: "15:00 - 21:00",
    tags: ["múa rối nước", "thăng long", "văn hóa dân gian", "hồ gươm"],
    rating: 4.7,
    avgDuration: 60,
    features: { liveMusic: true, airConditionedTheater: true }
  },

  // ==========================================
  // TP. HỒ CHÍ MINH
  // ==========================================
  // ATTRACTION
  {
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
    avgDuration: 120,
    features: { guidedTours: true, parking: true }
  },
  {
    name: "Chợ Bến Thành",
    category: "ATTRACTION",
    city: "TP. Hồ Chí Minh",
    address: "Đường Lê Lợi, Phường Bến Thành, Quận 1, TP. Hồ Chí Minh",
    latitude: 10.7725,
    longitude: 106.6980,
    priceLevel: 1,
    avgPriceVnd: 0,
    description: "Khu chợ trăm năm tuổi với tháp đồng hồ 4 mặt đặc trưng, biểu tượng giao thương sầm uất của Sài Gòn quy tụ hàng trăm quầy hàng thủ công mỹ nghệ, quà lưu niệm và ẩm thực phong phú.",
    images: [
      { url: "https://images.unsplash.com/photo-1552832230-c0197dd311b5?w=1200&auto=format&fit=crop&q=80", caption: "Tháp đồng hồ Chợ Bến Thành biểu tượng của Sài Gòn" }
    ],
    openingHours: "06:00 - 22:00",
    tags: ["chợ bến thành", "biểu tượng sài gòn", "mua sắm", "ẩm thực"],
    rating: 4.5,
    avgDuration: 90,
    features: { streetFood: true, souvenirs: true }
  },

  // RESTAURANT
  {
    name: "Cơm Tấm Ba Ghiền",
    category: "RESTAURANT",
    city: "TP. Hồ Chí Minh",
    address: "84 Đặng Văn Ngữ, Phường 10, Phú Nhuận, TP. Hồ Chí Minh",
    latitude: 10.7932,
    longitude: 106.6710,
    priceLevel: 1,
    avgPriceVnd: 85000,
    description: "Miếng sườn cốt lết khổng lồ nướng than hoa vàng rượm che kín cả đĩa cơm tấm, thơm nức mũi hương sả ớt mật ong, kèm bì dẻo, chả trứng béo và chén mỡ hành tóp mỡ giòn tan.",
    images: [
      { url: "https://images.unsplash.com/photo-1540420773420-3366772f4999?w=1200&auto=format&fit=crop&q=80", caption: "Dĩa cơm tấm sườn nướng siêu to khổng lồ Ba Ghiền" }
    ],
    openingHours: "07:00 - 21:00",
    tags: ["cơm tấm", "sườn nướng", "ba ghiền", "đặc sản sài gòn"],
    rating: 4.6,
    avgDuration: 40,
    features: { takeAway: true, authenticLocal: true }
  },

  // HOTEL
  {
    name: "The Reverie Saigon",
    category: "HOTEL",
    city: "TP. Hồ Chí Minh",
    address: "22-36 Nguyễn Huệ & 57-69F Đồng Khởi, Bến Nghé, Quận 1, TP. Hồ Chí Minh",
    latitude: 10.7745,
    longitude: 106.7042,
    priceLevel: 4,
    avgPriceVnd: 7200000,
    description: "Khách sạn siêu sang bậc nhất Sài Gòn theo phong cách quý tộc Ý lộng lẫy, nội thất mạ vàng và đá cẩm thạch trứ danh, tọa lạc ngay phố đi bộ Nguyễn Huệ danh giá.",
    images: [
      { url: "https://images.unsplash.com/photo-1582719508461-905c673771fd?w=1200&auto=format&fit=crop&q=80", caption: "Nội thất hoàng gia xa hoa tráng lệ tại The Reverie Saigon" }
    ],
    openingHours: "Mở cả ngày",
    tags: ["luxury 6 sao", "quận 1", "nguyễn huệ", "sang trọng bậc nhất"],
    rating: 4.9,
    features: { wifi: true, pool: true, spa: true, luxuryDining: true, helicopterPad: true }
  },

  // ACTIVITY
  {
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
    avgDuration: 90,
    features: { riverView: true, airConditionedCabins: true }
  },

  // ==========================================
  // NHA TRANG
  // ==========================================
  // ATTRACTION
  {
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
    avgDuration: 75,
    features: { culturalPerformance: true }
  },

  // RESTAURANT
  {
    name: "Bún Cá Sứa Năm Beo",
    category: "RESTAURANT",
    city: "Nha Trang",
    address: "B2 Chung cư Phan Bội Châu, Vạn Thạnh, TP. Nha Trang",
    latitude: 12.2530,
    longitude: 109.1925,
    priceLevel: 1,
    avgPriceVnd: 50000,
    description: "Tô bún cá sứa thanh ngọt tự nhiên ninh từ cá cờ và xương cá thu, miếng sứa trắng trong giòn sần sật, chả cá chiên dai thơm ăn kèm rau ghém thanh mát.",
    images: [
      { url: "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=1200&auto=format&fit=crop&q=80", caption: "Tô bún cá sứa tươi ngon ngọt thanh đặc sản Nha Trang" }
    ],
    openingHours: "06:00 - 21:00",
    tags: ["bún cá sứa", "năm beo", "đặc sản nha trang", "hải sản"],
    rating: 4.6,
    avgDuration: 40,
    features: { authenticLocal: true }
  },
  {
    name: "Quán Chay Tuỳ Duyên",
    category: "RESTAURANT",
    city: "Đà Lạt",
    address: "Số 3 Phù Đổng Thiên Vương, Phường 8, TP. Đà Lạt",
    latitude: 11.9567,
    longitude: 108.4452,
    priceLevel: 1,
    avgPriceVnd: 45000,
    description: "Quán cơm chay thanh tịnh nổi tiếng Đà Lạt với đa dạng các món chay thơm ngon, cơm tự chọn, hủ tiếu chay, lẩu nấm chay bổ dưỡng trong không gian mộc mạc ấm cúng.",
    images: [
      { url: "https://images.unsplash.com/photo-1540420773420-3366772f4999?w=1200&auto=format&fit=crop&q=80", caption: "Món ăn chay thanh đạm tươi ngon tại Quán Chay Tuỳ Duyên" }
    ],
    openingHours: "07:00 - 20:30",
    tags: ["ẩm thực chay", "ăn chay", "cơm chay", "thanh tịnh", "bình dân"],
    rating: 4.7,
    avgDuration: 50,
    features: { takeAway: true, wifi: true }
  },
  {
    name: "Nhà Hàng Chay Hoa Sen",
    category: "RESTAURANT",
    city: "Đà Lạt",
    address: "Số 62 Phan Đình Phùng, Phường 1, TP. Đà Lạt",
    latitude: 11.9448,
    longitude: 108.4356,
    priceLevel: 2,
    avgPriceVnd: 75000,
    description: "Nhà hàng ẩm thực chay lâu năm tại trung tâm Đà Lạt, thực đơn phong phú từ lẩu nấm, gỏi ngó sen đến các món chay truyền thống tinh tế, không gian trang nhã.",
    images: [
      { url: "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=1200&auto=format&fit=crop&q=80", caption: "Không gian trang nhã và món chay đặc sắc tại Hoa Sen" }
    ],
    openingHours: "06:30 - 21:00",
    tags: ["ẩm thực chay", "nhà hàng chay", "lẩu chay", "hoa sen", "tinh tế"],
    rating: 4.6,
    avgDuration: 60,
    features: { takeAway: true, wifi: true }
  },

  // HOTEL
  {
    name: "Vinpearl Resort & Spa Nha Trang Bay",
    category: "HOTEL",
    city: "Nha Trang",
    address: "Đảo Hòn Tre, Vĩnh Nguyên, TP. Nha Trang",
    latitude: 12.2185,
    longitude: 109.2450,
    priceLevel: 4,
    avgPriceVnd: 3200000,
    description: "Khu nghỉ dưỡng 5 sao hình cánh cung trắng muốt ôm lấy vịnh biển Nha Trang trong xanh trên đảo Hòn Tre, kết hợp công viên giải trí VinWonders đỉnh cao.",
    images: [
      { url: "https://images.unsplash.com/photo-1566073771259-6a8506099945?w=1200&auto=format&fit=crop&q=80", caption: "Khu nghỉ dưỡng Vinpearl Resort & Spa Nha Trang Bay trên đảo Hòn Tre" }
    ],
    openingHours: "Mở cả ngày",
    tags: ["resort 5 sao", "đảo hòn tre", "vinpearl", "bãi biển riêng", "hồ bơi lớn"],
    rating: 4.8,
    features: { privateBeach: true, cableCar: true, pool: true, themeParkAccess: true }
  },

  // ACTIVITY
  {
    name: "Lặn Biển Ngắm San Hô Hòn Mun",
    category: "ACTIVITY",
    city: "Nha Trang",
    address: "Khu bảo tồn biển Hòn Mun, Vịnh Nha Trang",
    latitude: 12.1670,
    longitude: 109.3030,
    priceLevel: 3,
    avgPriceVnd: 600000,
    description: "Khu bảo tồn biển sinh thái đa dạng bậc nhất Việt Nam với hơn 1.500 loài sinh vật biển và rạn san hô rực rỡ sắc màu, trải nghiệm lặn bình dưỡng khí (scuba diving) đỉnh cao.",
    images: [
      { url: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=1200&auto=format&fit=crop&q=80", caption: "Làn nước trong vắt lặn ngắm rạn san hô Hòn Mun" }
    ],
    openingHours: "07:30 - 15:00",
    tags: ["lặn biển", "hòn mun", "san hô", "sinh thái biển", "vịnh nha trang"],
    rating: 4.9,
    avgDuration: 240,
    features: { scubaDiving: true, certifiedInstructors: true, boatTransfer: true }
  }
];

export const SEED_PLACES: SeedPlaceItem[] = [
  ...BASE_PLACES,
  ...NEW_CITIES_PLACES,
];
