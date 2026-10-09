/**
 * Dữ liệu mẫu cho nhóm Quản trị viên — nay chỉ còn dùng làm tham chiếu/kiểu.
 *
 * Các trang admin đã đọc API thật:
 *  - Lịch trình → `GET /api/admin/trips` (+ `DELETE /api/trips/:id`)
 *  - Người dùng → `GET /api/admin/users` (+ `PATCH /api/admin/users/:id`)
 *
 * `MOCK_SETTINGS` vẫn được dùng ở `/admin/settings` vì schema Prisma KHÔNG có
 * model `Setting` và chưa có endpoint lưu cấu hình (trang đã ghi rõ).
 */

export interface AdminItinerary {
  id: string;
  title: string;
  city: string;
  days: number;
  people: number;
  totalBudgetVnd: number | null;
  userId: string;
  userName: string;
  itemCounts: number;
  createdAt: string;
}

export interface AdminUser {
  id: string;
  email: string;
  name: string | null;
  role: "admin" | "user";
  itineraryCount: number;
  reviewCount: number;
  createdAt: string;
  status: "active" | "suspended";
}

export const MOCK_ITINERARIES: AdminItinerary[] = [
  {
    id: "it-01",
    title: "Khám phá Đà Nẵng — Hội An",
    city: "Đà Nẵng",
    days: 3,
    people: 2,
    totalBudgetVnd: 5_000_000,
    userId: "us-01",
    userName: "Võ Đạt Hải",
    itemCounts: 11,
    createdAt: "2026-10-04T08:20:00.000Z",
  },
  {
    id: "it-02",
    title: "Nghỉ dưỡng cuối tuần Đà Lạt",
    city: "Đà Lạt",
    days: 4,
    people: 2,
    totalBudgetVnd: 8_500_000,
    userId: "us-02",
    userName: "Bùi Thảo Vy",
    itemCounts: 14,
    createdAt: "2026-10-02T03:10:00.000Z",
  },
  {
    id: "it-03",
    title: "Food tour Sài Gòn",
    city: "TP. Hồ Chí Minh",
    days: 2,
    people: 4,
    totalBudgetVnd: 2_000_000,
    userId: "us-03",
    userName: "Trần Quốc Bảo",
    itemCounts: 8,
    createdAt: "2026-09-30T11:45:00.000Z",
  },
  {
    id: "it-04",
    title: "Hà Nội 1 ngày đi bộ",
    city: "Hà Nội",
    days: 1,
    people: 1,
    totalBudgetVnd: 500_000,
    userId: "us-04",
    userName: "Đặng Khánh Linh",
    itemCounts: 6,
    createdAt: "2026-09-28T06:00:00.000Z",
  },
  {
    id: "it-05",
    title: "Côn Đảo 3 ngày",
    city: "TP. Hồ Chí Minh",
    days: 3,
    people: 2,
    totalBudgetVnd: null,
    userId: "us-01",
    userName: "Võ Đạt Hải",
    itemCounts: 0,
    createdAt: "2026-10-05T09:30:00.000Z",
  },
  {
    id: "it-06",
    title: "Sapa trekking",
    city: "Hà Nội",
    days: 2,
    people: 3,
    totalBudgetVnd: 3_200_000,
    userId: "us-05",
    userName: "Hoàng Văn Nam",
    itemCounts: 7,
    createdAt: "2026-09-25T02:15:00.000Z",
  },
];

export const MOCK_USERS: AdminUser[] = [
  {
    id: "us-01",
    email: "haidao@example.com",
    name: "Võ Đạt Hải",
    role: "admin",
    itineraryCount: 2,
    reviewCount: 1,
    createdAt: "2026-08-12T02:15:00.000Z",
    status: "active",
  },
  {
    id: "us-02",
    email: "vybui@example.com",
    name: "Bùi Thảo Vy",
    role: "user",
    itineraryCount: 1,
    reviewCount: 1,
    createdAt: "2026-08-20T05:40:00.000Z",
    status: "active",
  },
  {
    id: "us-03",
    email: "baotran@example.com",
    name: "Trần Quốc Bảo",
    role: "user",
    itineraryCount: 1,
    reviewCount: 1,
    createdAt: "2026-09-02T14:25:00.000Z",
    status: "active",
  },
  {
    id: "us-04",
    email: "linhdang@example.com",
    name: "Đặng Khánh Linh",
    role: "user",
    itineraryCount: 1,
    reviewCount: 1,
    createdAt: "2026-09-11T07:55:00.000Z",
    status: "active",
  },
  {
    id: "us-05",
    email: "namhoang@example.com",
    name: "Hoàng Văn Nam",
    role: "user",
    itineraryCount: 1,
    reviewCount: 1,
    createdAt: "2026-09-18T10:05:00.000Z",
    status: "suspended",
  },
  {
    id: "us-06",
    email: "guest@travel.ai",
    name: "Guest",
    role: "user",
    itineraryCount: 0,
    reviewCount: 0,
    createdAt: "2026-10-01T00:00:00.000Z",
    status: "active",
  },
];

/** Cấu hình hệ thống — mock, chưa lưu đâu. */
export const MOCK_SETTINGS = {
  defaultBudgetVnd: 5_000_000,
  defaultDays: 3,
  defaultPeople: 2,
  maxDays: 14,
  priceFreshnessDays: 30,
  weights: {
    cost: 0.25,
    food: 0.25,
    shopping: 0.25,
    entertainment: 0.25,
  },
  budgetSplit: {
    hotel: 40,
    restaurant: 30,
    attraction: 15,
    activity: 15,
  },
};
