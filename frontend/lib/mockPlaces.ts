import type { Place, PlaceReview, CommunityPost } from "./types";

/**
 * Dữ liệu mẫu cho nhóm Khám phá & Cộng đồng.
 *
 * Places lấy từ `database/places-template.csv` (16 địa điểm, 4 thành phố),
 * khớp model `Place` trong backend/prisma/schema.prisma.
 *
 * Shape response của listPlaces là `{ data, pagination }`
 * (xem backend/src/controllers/placeController.ts) — mockPlacesPage() mô phỏng
 * đúng cấu trúc đó để khi nối API chỉ cần thay phần fetch.
 */

export const MOCK_PLACES: Place[] = [
  {
    id: "pl-01",
    slug: "khach-suong-muong-thanh-da-nang",
    name: "Khách sạn Mường Thanh Đà Nẵng",
    category: "HOTEL",
    city: "Đà Nẵng",
    address: "270 Vo Nguyen Giap",
    latitude: 16.0544,
    longitude: 108.2469,
    priceLevel: 3,
    avgPriceVnd: 1_600_000,
    description: "Khách sạn view biển trung tâm",
    tags: ["view biển", "trung tâm", "hồ bơi"],
    rating: 4.5,
    reviewCount: 212,
    popularity: 92,
    priceSource: "MANUAL",
    createdAt: "2026-08-12T02:15:00.000Z",
  },
  {
    id: "pl-02",
    slug: "banh-xeo-ba-duong",
    name: "Bánh Xèo Bà Dưỡng",
    category: "RESTAURANT",
    city: "Đà Nẵng",
    address: "K280/23 Hoang Dieu",
    latitude: 16.0605,
    longitude: 108.2158,
    priceLevel: 1,
    avgPriceVnd: 50_000,
    description: "Quán bánh xèo nổi tiếng lâu đời",
    tags: ["bánh xèo", "địa phương", "giá rẻ"],
    rating: 4.7,
    reviewCount: 486,
    popularity: 97,
    priceSource: "ESTIMATED_LLM",
    createdAt: "2026-08-12T02:15:00.000Z",
  },
  {
    id: "pl-03",
    slug: "cau-rong",
    name: "Cầu Rồng",
    category: "ATTRACTION",
    city: "Đà Nẵng",
    address: "Bach Dang",
    latitude: 16.0611,
    longitude: 108.2272,
    priceLevel: 1,
    avgPriceVnd: 0,
    description: "Cầu rồng phun lửa nổi tiếng",
    tags: ["miễn phí", "check-in", "ban đêm"],
    rating: 4.6,
    reviewCount: 731,
    popularity: 99,
    priceSource: "MANUAL",
    createdAt: "2026-08-12T02:15:00.000Z",
  },
  {
    id: "pl-04",
    slug: "ba-na-hills",
    name: "Bà Nà Hills",
    category: "ACTIVITY",
    city: "Đà Nẵng",
    address: "An Son, Hoa Ninh",
    latitude: 15.9977,
    longitude: 107.9853,
    priceLevel: 3,
    avgPriceVnd: 850_000,
    description: "Khu du lịch trên núi với cầu Vàng",
    tags: ["cầu Vàng", "núi", "công viên giải trí"],
    rating: 4.6,
    reviewCount: 1_204,
    popularity: 98,
    priceSource: "GROUNDED_SEARCH",
    createdAt: "2026-08-12T02:15:00.000Z",
  },
  {
    id: "pl-05",
    slug: "khach-sach-colline-da-lat",
    name: "Khách sạn Colline",
    category: "HOTEL",
    city: "Đà Lạt",
    address: "10 Phan Boi Chau",
    latitude: 11.9422,
    longitude: 108.4385,
    priceLevel: 3,
    avgPriceVnd: 1_200_000,
    description: "Khách sạn trung tâm với kiến trúc hiện đại ấn tượng",
    tags: ["trung tâm", "kiến trúc", "view thành phố"],
    rating: 4.4,
    reviewCount: 168,
    popularity: 84,
    priceSource: "MANUAL",
    createdAt: "2026-08-12T02:15:00.000Z",
  },
  {
    id: "pl-06",
    slug: "lau-bo-ba-toa",
    name: "Lẩu Bò Ba Toa",
    category: "RESTAURANT",
    city: "Đà Lạt",
    address: "1/29 Hoang Dieu",
    latitude: 11.9395,
    longitude: 108.4303,
    priceLevel: 1,
    avgPriceVnd: 150_000,
    description: "Quán lẩu bò nức tiếng không gian mộc mạc giá bình dân",
    tags: ["lẩu", "giá rẻ", "mộc mạc"],
    rating: 4.5,
    reviewCount: 342,
    popularity: 88,
    priceSource: "ESTIMATED_LLM",
    createdAt: "2026-08-12T02:15:00.000Z",
  },
  {
    id: "pl-07",
    slug: "quan-truong-lam-vien",
    name: "Quảng trường Lâm Viên",
    category: "ATTRACTION",
    city: "Đà Lạt",
    address: "Tran Quoc Toan",
    latitude: 11.9385,
    longitude: 108.4442,
    priceLevel: 1,
    avgPriceVnd: 0,
    description:
      "Biểu tượng nụ hoa Atiso và hoa Dã quỳ bên hồ Xuân Hương",
    tags: ["miễn phí", "check-in", "công viên"],
    rating: 4.5,
    reviewCount: 512,
    popularity: 91,
    priceSource: "MANUAL",
    createdAt: "2026-08-12T02:15:00.000Z",
  },
  {
    id: "pl-08",
    slug: "khu-du-lich-langbiang",
    name: "Khu du lịch Langbiang",
    category: "ACTIVITY",
    city: "Đà Lạt",
    address: "Thi tran Lac Duong",
    latitude: 12.0465,
    longitude: 108.428,
    priceLevel: 2,
    avgPriceVnd: 120_000,
    description:
      "Trải nghiệm leo núi và đi xe Jeep ngắm toàn cảnh cao nguyên",
    tags: ["leo núi", "jeep", "thiên nhiên"],
    rating: 4.3,
    reviewCount: 274,
    popularity: 79,
    priceSource: "ESTIMATED_LLM",
    createdAt: "2026-08-12T02:15:00.000Z",
  },
  {
    id: "pl-09",
    slug: "sofitel-legend-metropole",
    name: "Sofitel Legend Metropole",
    category: "HOTEL",
    city: "Hà Nội",
    address: "15 Ngo Quyen",
    latitude: 21.0261,
    longitude: 105.8553,
    priceLevel: 3,
    avgPriceVnd: 4_500_000,
    description:
      "Khách sạn 5 sao mang đậm kiến trúc Pháp cổ điển sang trọng",
    tags: ["5 sao", "sang trọng", "kiến trúc Pháp"],
    rating: 4.8,
    reviewCount: 396,
    popularity: 95,
    priceSource: "GROUNDED_SEARCH",
    createdAt: "2026-08-12T02:15:00.000Z",
  },
  {
    id: "pl-10",
    slug: "pho-gia-truyen-bat-dan",
    name: "Phở Gia Truyền Bát Đàn",
    category: "RESTAURANT",
    city: "Hà Nội",
    address: "49 Bat Dan",
    latitude: 21.0315,
    longitude: 105.8465,
    priceLevel: 1,
    avgPriceVnd: 60_000,
    description:
      "Quán phở bò truyền thống phải xếp hàng nổi tiếng phố cổ",
    tags: ["phở", "truyền thống", "phố cổ"],
    rating: 4.6,
    reviewCount: 892,
    popularity: 96,
    priceSource: "MANUAL",
    createdAt: "2026-08-12T02:15:00.000Z",
  },
  {
    id: "pl-11",
    slug: "ho-hoan-kiem",
    name: "Hồ Hoàn Kiếm",
    category: "ATTRACTION",
    city: "Hà Nội",
    address: "Dinh Tien Hoang",
    latitude: 21.0285,
    longitude: 105.8522,
    priceLevel: 1,
    avgPriceVnd: 0,
    description: "Trái tim của thủ đô với Tháp Rùa và Đền Ngọc Sơn",
    tags: ["miễn phí", "lịch sử", "dạo bộ"],
    rating: 4.7,
    reviewCount: 1_043,
    popularity: 99,
    priceSource: "MANUAL",
    createdAt: "2026-08-12T02:15:00.000Z",
  },
  {
    id: "pl-12",
    slug: "mua-rot-nuoc-thang-long",
    name: "Xem Múa rối nước Thăng Long",
    category: "ACTIVITY",
    city: "Hà Nội",
    address: "57B Dinh Tien Hoang",
    latitude: 21.0305,
    longitude: 105.8526,
    priceLevel: 2,
    avgPriceVnd: 150_000,
    description: "Thưởng thức nghệ thuật truyền thống độc đáo của Việt Nam",
    tags: ["văn hoá", "buổi tối", "truyền thống"],
    rating: 4.5,
    reviewCount: 418,
    popularity: 87,
    priceSource: "ESTIMATED_LLM",
    createdAt: "2026-08-12T02:15:00.000Z",
  },
  {
    id: "pl-13",
    slug: "vinpearl-landmark-81",
    name: "Vinpearl Landmark 81",
    category: "HOTEL",
    city: "TP. Hồ Chí Minh",
    address: "720A Dien Bien Phu",
    latitude: 10.795,
    longitude: 106.7218,
    priceLevel: 3,
    avgPriceVnd: 3_500_000,
    description:
      "Khách sạn cao cấp tọa lạc tại tòa nhà cao nhất Việt Nam",
    tags: ["5 sao", "view thành phố", "cao cấp"],
    rating: 4.7,
    reviewCount: 524,
    popularity: 94,
    priceSource: "GROUNDED_SEARCH",
    createdAt: "2026-08-12T02:15:00.000Z",
  },
  {
    id: "pl-14",
    slug: "com-tam-ba-ghien",
    name: "Cơm Tấm Ba Ghiền",
    category: "RESTAURANT",
    city: "TP. Hồ Chí Minh",
    address: "84 Dang Van Ngu",
    latitude: 10.7938,
    longitude: 106.6749,
    priceLevel: 1,
    avgPriceVnd: 80_000,
    description: "Quán cơm tấm sườn nướng khổng lồ đậm vị Sài Gòn",
    tags: ["cơm tấm", "giá rẻ", "địa phương"],
    rating: 4.6,
    reviewCount: 657,
    popularity: 93,
    priceSource: "MANUAL",
    createdAt: "2026-08-12T02:15:00.000Z",
  },
  {
    id: "pl-15",
    slug: "dinh-doc-lap",
    name: "Dinh Độc Lập",
    category: "ATTRACTION",
    city: "TP. Hồ Chí Minh",
    address: "135 Nam Ky Khoi Nghia",
    latitude: 10.777,
    longitude: 106.6953,
    priceLevel: 1,
    avgPriceVnd: 65_000,
    description:
      "Di tích lịch sử nổi tiếng với kiến trúc độc đáo ngay trung tâm",
    tags: ["lịch sử", "kiến trúc", "trung tâm"],
    rating: 4.6,
    reviewCount: 588,
    popularity: 90,
    priceSource: "MANUAL",
    createdAt: "2026-08-12T02:15:00.000Z",
  },
  {
    id: "pl-16",
    slug: "an-troi-tren-tau-song-sai-gon",
    name: "Ăn tối trên tàu sông Sài Gòn",
    category: "ACTIVITY",
    city: "TP. Hồ Chí Minh",
    address: "Ben Bach Dang",
    latitude: 10.7725,
    longitude: 106.7065,
    priceLevel: 3,
    avgPriceVnd: 500_000,
    description:
      "Trải nghiệm du ngoạn và ăn tối lãng mạn ngắm thành phố về đêm",
    tags: ["buổi tối", "sông", "lãng mạn"],
    rating: 4.4,
    reviewCount: 197,
    popularity: 81,
    priceSource: "ESTIMATED_LLM",
    createdAt: "2026-08-12T02:15:00.000Z",
  },
];

/** Đánh giá theo placeId — model `Review` trong schema. */
export const MOCK_REVIEWS: PlaceReview[] = [
  {
    id: "rv-01",
    placeId: "pl-02",
    userName: "Nguyễn Minh Anh",
    rating: 5,
    comment:
      "Bánh xèo giòn, nhân nhiều, nước chấm đậm vị. Đi sớm khỏi xếp hàng.",
    createdAt: "2026-09-28T09:20:00.000Z",
    status: "approved",
    helpful: 24,
  },
  {
    id: "rv-02",
    placeId: "pl-02",
    userName: "Trần Quốc Bảo",
    rating: 4,
    comment:
      "Ngon nhưng không gian hơi chật, giờ cao điểm phải chờ khoảng 15 phút.",
    createdAt: "2026-09-21T12:05:00.000Z",
    status: "approved",
    helpful: 11,
  },
  {
    id: "rv-03",
    placeId: "pl-04",
    userName: "Lê Thu Hà",
    rating: 5,
    comment:
      "Cầu Vàng đẹp hơn ảnh, nên đi ngày thường cho ít người. Giá vé hơi cao nhưng xứng đáng.",
    createdAt: "2026-10-01T03:40:00.000Z",
    status: "approved",
    helpful: 38,
  },
  {
    id: "rv-04",
    placeId: "pl-04",
    userName: "Phạm Đăng Khoa",
    rating: 2,
    comment: "Ngày mình đi sương mù kín, không thấy gì. Tối qua。",
    createdAt: "2026-10-03T07:15:00.000Z",
    status: "pending",
    helpful: 0,
  },
  {
    id: "rv-05",
    placeId: "pl-01",
    userName: "Võ Đạt Hải",
    rating: 5,
    comment:
      "Phòng view biển, nhân viên thân thiện. Cách biển 1 phút đi bộ.",
    createdAt: "2026-09-15T14:30:00.000Z",
    status: "approved",
    helpful: 19,
  },
  {
    id: "rv-06",
    placeId: "pl-10",
    userName: "Đặng Khánh Linh",
    rating: 4,
    comment: "Phở đậm vị, đông đúng như lời đồn. Phải xếp hàng khá lâu.",
    createdAt: "2026-09-30T01:50:00.000Z",
    status: "approved",
    helpful: 42,
  },
  {
    id: "rv-07",
    placeId: "pl-11",
    userName: "Hoàng Văn Nam",
    rating: 1,
    comment: "Quảng cáo sai sự thật, địa điểm không tồn tại.",
    createdAt: "2026-10-04T06:00:00.000Z",
    status: "pending",
    helpful: 0,
  },
  {
    id: "rv-08",
    placeId: "pl-07",
    userName: "Bùi Thảo Vy",
    rating: 5,
    comment:
      "Check-in cực đẹp, buổi chiều mát. Nên kết hợp đi bộ quanh hồ Xuân Hương.",
    createdAt: "2026-09-25T08:10:00.000Z",
    status: "approved",
    helpful: 31,
  },
];

/** Bài viết cộng đồng — model `Post` trong schema. */
export const MOCK_POSTS: CommunityPost[] = [
  {
    id: "po-01",
    title: "3 ngày 2 đêm Đà Nẵng với 4,8 triệu cho 2 người — chi tiết từng khoản",
    excerpt:
      "Mình vừa đi về, tổng kết đủ chi phí từ vé máy bay tới ăn uống. Phần lớn là ăn địa phương nên rẻ hơn dự kiến khá nhiều.",
    authorName: "Võ Đạt Hải",
    city: "Đà Nẵng",
    days: 3,
    budgetVnd: 4_800_000,
    likes: 142,
    comments: 37,
    tags: ["kinh nghiệm", "ngân sách thấp"],
    createdAt: "2026-10-04T10:00:00.000Z",
    featured: true,
  },
  {
    id: "po-02",
    title: "Đà Lạt 2 ngày: lộ trình không phải xếp hàng ở quán nào",
    excerpt:
      "Chia sẻ khung giờ đến từng quán để không phải chờ. Mình đã test trực tiếp trong 2 chuyến đi tháng 9 và 10.",
    authorName: "Bùi Thảo Vy",
    city: "Đà Lạt",
    days: 2,
    budgetVnd: 2_200_000,
    likes: 98,
    comments: 21,
    tags: ["ẩm thực", "tips"],
    createdAt: "2026-10-02T05:30:00.000Z",
    featured: false,
  },
  {
    id: "po-03",
    title: "Hà Nội cuối tuần: 6 điểm miễn phí đi bộ được trong 1 ngày",
    excerpt:
      "Toàn bộ trong khu phố cổ, đi bộ hết, không tốn phí vé vào cửa. Phù hợp nếu bạn chỉ có 1 ngày rảnh.",
    authorName: "Đặng Khánh Linh",
    city: "Hà Nội",
    days: 1,
    budgetVnd: 500_000,
    likes: 76,
    comments: 14,
    tags: ["miễn phí", "đi bộ"],
    createdAt: "2026-09-29T02:15:00.000Z",
    featured: false,
  },
  {
    id: "po-04",
    title: "Sài Gòn ăn tối: 5 quán cơm tấm mở sau 22h",
    excerpt:
      "Dành cho chuyến bay muộn hoặc bạn nào thức khuya. Giá dưới 100k một suất, phần nhiều no.",
    authorName: "Trần Quốc Bảo",
    city: "TP. Hồ Chí Minh",
    days: 1,
    budgetVnd: 600_000,
    likes: 64,
    comments: 9,
    tags: ["ẩm thực", "ban đêm"],
    createdAt: "2026-09-26T16:45:00.000Z",
    featured: false,
  },
];

/** Các thành phố có dữ liệu — dùng cho filter. */
export const CITIES = [
  "Đà Nẵng",
  "Đà Lạt",
  "Hà Nội",
  "TP. Hồ Chí Minh",
];

export const CATEGORIES = [
  "HOTEL",
  "RESTAURANT",
  "ATTRACTION",
  "ACTIVITY",
] as const;

/**
 * Lọc + phân trang — mô phỏng đúng logic của `listPlaces`
 * (placeController.ts) với cùng các query param: category, city,
 * minRating, maxPrice, tags, search, sort.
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
