/**
 * Kiểu dữ liệu dùng chung cho toàn bộ frontend.
 *
 * Chuẩn khớp với response thật của backend:
 *  - `POST /api/planner/generate` → { data: { intent, pool, itinerary }, meta }
 *    (xem backend/src/controllers/plannerController.ts)
 *  - `PlannerResult.itinerary.days[].activities[]`
 *    (xem backend/src/services/plannerService.ts)
 *  - `GET /api/destinations` → { data: Place[], pagination }
 *    (xem backend/src/controllers/placeController.ts)
 *  - Place / Review / Post → backend/prisma/schema.prisma
 *
 * Mock phải cùng shape với kiểu bên dưới để khi bật backend chỉ cần
 * đổi phần fetch, không sửa component.
 */

/** Khớp enum PlaceCategory trong prisma/schema.prisma */
export type PlaceCategory = "HOTEL" | "RESTAURANT" | "ATTRACTION" | "ACTIVITY";

/** Khớp enum PriceSource trong prisma/schema.prisma */
export type PriceSource =
  | "GOOGLE_PLACES"
  | "GROUNDED_SEARCH"
  | "ESTIMATED_LLM"
  | "MANUAL";

/** Loại hoạt động hiển thị trên timeline — mở rộng thêm TRANSPORT (backend không có). */
export type ActivityType = PlaceCategory | "TRANSPORT" | "FOOD";

/** Khớp enum EditIntent trong prisma/schema.prisma — dùng cho quick-reply của AI chat. */
export type EditIntent =
  | "ADD"
  | "REMOVE"
  | "REPLACE"
  | "REOPTIMIZE_ROUTE"
  | "ADJUST_BUDGET";

export interface ExtractedIntent {
  city: string;
  days: number;
  people: number;
  budget: "low" | "medium" | "high";
  targetBudgetVnd?: number | null;
  interests: string[];
  mealPreferences: {
    breakfast: string[];
    lunch: string[];
    dinner: string[];
    general: string[];
  };
  vibe: string;
}

export interface Activity {
  id?: string;
  /** placeId thật từ DB (null với hoạt động thêm tay trên UI) — dùng để persist về /trips/:id */
  placeId?: string | null;
  time: string;
  title: string;
  description?: string;
  /** Lý do AI đề xuất địa điểm này tương ứng với gu của khách */
  rationale?: string;
  /** Mẹo trải nghiệm thực tế từ AI (món nên thử, góc chụp ảnh, thời điểm) */
  experienceTip?: string;
  type: ActivityType;
  costVnd?: number;
  /** Timeline marker already accounted for in the accommodation summary. */
  costIncludedInAccommodation?: boolean;
  /** true nếu backend tự lấp chỗ trống do LLM bỏ sót (xem validateAndRepair) */
  filledByFallback?: boolean;
  latitude?: number | null;
  longitude?: number | null;
  avgDuration?: number | null;
  openingHours?: any;
  scheduleIssue?: ActivityScheduleIssue;
}

export type ScheduleIssueCode =
  | "CLOSED_HOURS"
  | "INSUFFICIENT_DURATION"
  | "SCHEDULE_TOO_PACKED";

export interface ActivityScheduleIssue {
  code: ScheduleIssueCode;
  severity: "error" | "warning";
  message: string;
  expectedDuration?: number;
  allocatedDuration?: number;
  openingHours?: string;
  scheduledTime?: string;
}

export type ScheduleFeasibilityIssueType =
  | "distance"
  | "travel_time"
  | "long_leg"
  | "opening_hours"
  | "schedule_packed"
  | "insufficient_duration"
  | "context_mismatch"
  | "hotel_placement"
  | "day_overload"
  | "day_underload"
  | "duplicate";

export interface ScheduleFeasibilityIssue {
  type: ScheduleFeasibilityIssueType;
  severity: "warning" | "error";
  title: string;
  message: string;
}

export interface PendingScheduleChange {
  type: "intra-day" | "cross-day";
  activityTitle: string;
  dayIndex: number;
  fromDayIndex?: number;
  toDayIndex?: number;
  fromIndex: number;
  toIndex: number;
  oldDistanceKm: number;
  newDistanceKm: number;
  oldTravelMinutes: number;
  newTravelMinutes: number;
  timedItems?: Activity[];
  issues: ScheduleFeasibilityIssue[];
}

export type VehicleMode = "car" | "bike" | "walking" | "bus";
export type LegStatus = "calculated" | "missing_coords" | "same_location";

export interface RouteSegment {
  from: string;
  to: string;
  fromCoords?: { lat: number | null; lng: number | null };
  toCoords?: { lat: number | null; lng: number | null };
  distanceKm: number;
  crowFliesKm?: number;
  estimatedMinutes: number;
  missingCoords?: boolean;
  status?: LegStatus;
  warning?: string;
  byVehicle?: {
    car: { distanceKm: number; estimatedMinutes: number };
    bike: { distanceKm: number; estimatedMinutes: number };
    walking?: { distanceKm: number; estimatedMinutes: number };
  };
}

export interface DayRouteInfo {
  totalDistanceKm: number;
  estimatedTravelMinutes: number;
  isEstimate?: boolean;
  calculationMethod?: "road_matrix_estimate" | "vietmap_routing";
  hasMissingCoords?: boolean;
  missingCoordsLegs?: number;
  totalLegs?: number;
  validLegs?: number;
  warning?: string;
  byVehicle?: {
    car: { totalDistanceKm: number; estimatedMinutes: number };
    bike: { totalDistanceKm: number; estimatedMinutes: number };
  };
  segments?: RouteSegment[];
}

export interface DayPlan {
  dayIndex: number;
  theme?: string;
  pacingSummary?: string;
  estimatedCostVnd: number;
  items: Activity[];
  route?: DayRouteInfo;
}

export interface BudgetSummary {
  totalBudgetVnd: number;
  estimatedTotalCostVnd: number;
  isOverBudget: boolean;
  overBudgetByVnd: number;
  status?: "complete" | "incomplete" | "partial";
}

/** Khớp `PlannerResult.itinerary.stats` — số liệu pipeline, hiển thị ở "engine panel". */
export interface PlannerStats {
  plannerTotal: number;
  plannerValid: number;
  plannerHallucinated: number;
  plannerDuplicate: number;
  plannerSemanticHard: number;
  canonicalMismatchCount?: number;
  slotCategoryMismatchCount?: number;
  hardConstraintSatisfactionRate?: number;
  criticCaught: number;
  llmFilled: number;
  backendFilled: number;
  skippedSlots: number;
  hallucinations: number;
  hardCaught: number;
  plannerSelectionRate: number;
}

export type ConstraintStatus = "satisfied" | "unavailable" | "conflict" | "unverified";

export interface ConstraintItem {
  id: string;
  name: string;
  status: ConstraintStatus;
  category: "destination" | "meal" | "activity" | "accommodation" | "spatial";
  detail: string;
}

export interface AccommodationInfo {
  required: boolean;
  status?: ConstraintStatus;
  conflictReason?: string | null;
  location?: string | null;
  near?: string | null;
  hotel: Place | null;
  distanceToAnchorKm?: number | null;
  anchorName?: string | null;
  nights: number;
  estimatedCostVnd: number | null;
}

export interface PlannerResult {
  title: string;
  overviewStory?: string;
  explanation: string;
  intent: ExtractedIntent;
  pool: {
    hotels: number;
    mainDining: number;
    cafeAndSnacks: number;
    attractions: number;
  };
  hotel?: Place | null;
  accommodation?: AccommodationInfo | null;
  activitiesCost?: number;
  hotelCost?: number;
  days: DayPlan[];
  budgetSummary: BudgetSummary;
  budgetStatus?: "confirmed" | "incomplete";
  constraintsSummary?: ConstraintItem[];
  stats?: PlannerStats;
  unmetRequirements?: string[];
  validationErrors?: string[];
}

/** Số liệu thống nhất cho các ô stat (engine panel / trang chủ). */
export interface StatItem {
  label: string;
  value: string | number;
  hint?: string;
  tone?: "neutral" | "good" | "warn";
}

/* ============================================================
   Khám phá & Cộng đồng
   ============================================================ */

export interface PlaceImage {
  url: string;
  caption?: string | null;
}

/** Khớp model `Place` (prisma/schema.prisma). */
export interface Place {
  id: string;
  slug?: string | null;
  name: string;
  category: PlaceCategory;
  city: string;
  address?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  description?: string | null;
  openingHours?: string | { open?: string; close?: string; daysOpen?: string[] } | null;
  images?: Array<PlaceImage | string> | null;
  tags: string[];
  /** 1-4, lọc thô ban đầu / fallback */
  priceLevel?: number | null;
  /** vé/bữa ăn theo lượt, giá phòng/đêm (HOTEL) */
  avgPriceVnd?: number | null;
  priceSource?: PriceSource | null;
  priceUpdatedAt?: string | null;
  rating?: number | null;
  /** extra field cho UI — backend tính từ reviews APPROVED */
  reviewCount?: number;
  popularity?: number;
  createdAt?: string;
}

/** Khớp model `Review` + trạng thái duyệt (admin). */
export interface PlaceReview {
  id: string;
  placeId: string;
  userName: string;
  rating: number;
  comment?: string | null;
  createdAt: string;
  helpful: number;
  /** Trạng thái moderation — đã có trong backend (PENDING/APPROVED/REJECTED) */
  status: "approved" | "pending" | "rejected";
  rejectionReason?: string | null;
  /** user hiện tại đã vote "hữu ích" chưa (cần đăng nhập) */
  votedByMe?: boolean;
}

/** Khớp model `Post` (prisma/schema.prisma) — comments đếm từ bảng Comment thật */
export interface CommunityPost {
  id: string;
  userId?: string;
  title: string;
  content?: string;
  excerpt: string;
  authorName: string;
  city: string;
  days: number;
  budgetVnd: number;
  likes: number;
  /** Số bình luận thật (bảng Comment) */
  comments: number;
  /** user hiện tại đã thích bài này chưa (cần đăng nhập) */
  likedByMe?: boolean;
  tags: string[];
  images?: string[];
  createdAt: string;
  featured: boolean;
}

/** Bình luận bài viết — GET/POST /api/posts/:id/comments */
export interface PostComment {
  id: string;
  userId?: string;
  parentId?: string | null;
  content: string;
  authorName: string;
  likes: number;
  likedByMe?: boolean;
  createdAt: string;
  replyCount?: number;
  replies?: PostComment[];
}

export type NotificationType = "POST_LIKE" | "POST_COMMENT" | "COMMENT_REPLY" | "COMMENT_LIKE" | "REVIEW_APPROVED" | "REVIEW_REJECTED";

export interface AppNotification {
  id: string;
  userId: string;
  actorId: string;
  actor: {
    id: string;
    name: string | null;
    email: string;
    displayName: string;
  };
  type: NotificationType;
  postId?: string | null;
  post?: {
    id: string;
    title: string;
  } | null;
  commentId?: string | null;
  content?: string | null;
  isRead: boolean;
  createdAt: string;
}

/** Response chuẩn của GET /api/destinations */
export interface Paginated<T> {
  data: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    pages: number;
  };
}

/* ============================================================
   Quản trị viên
   ============================================================ */

/** Dòng thống kê cho dashboard admin. */
export interface AdminMetric {
  label: string;
  value: string;
  delta?: string;
  deltaTone?: "up" | "down" | "flat";
  hint: string;
}

/** Bản ghi trong bảng admin — union để bảng generic dùng được. */
export type AdminRow = Record<string, string | number | null | undefined>;

/** Đánh giá đang chờ duyệt (rút gọn) — GET /api/admin/stats */
export interface PendingReviewSummary {
  id: string;
  userName: string;
  rating: number;
  comment?: string | null;
  createdAt: string;
}

/** Một dòng trong bảng lịch trình quản trị — GET /api/admin/trips */
export interface AdminTripSummary {
  id: string;
  title: string;
  city: string;
  days: number;
  people: number;
  totalBudgetVnd: number | null;
  userName: string;
  itemCount: number;
  createdAt: string;
}

/** Số liệu dashboard — GET /api/admin/stats */
export interface AdminStats {
  counts: {
    users: number;
    places: number;
    trips: number;
    posts: number;
    comments: number;
    reviews: number;
    reviewsPending: number;
  };
  /** Giá trung bình một lượt trên toàn bộ Place (VND) */
  avgPriceVnd: number;
  byCity: Array<{ city: string; count: number }>;
  recentPlaces: Place[];
  pendingReviews: PendingReviewSummary[];
}
