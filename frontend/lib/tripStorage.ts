/**
 * Quản lý lưu trữ tiến trình lập lịch trình phía client (localStorage):
 * - Tự động xóa sạch khi người dùng Đăng xuất (tránh lưu vĩnh viễn hoặc rò rỉ dữ liệu tài khoản).
 * - Tự động hết hạn theo thời gian (TTL 24 giờ) để không bị kẹt tiến trình cũ vĩnh viễn.
 * - Phân tách dữ liệu theo phiên người dùng: tránh hiển thị nhầm kế hoạch của tài khoản khác.
 * - Cho phép chuyển giao bản nháp của khách (guest) khi vừa đăng ký/đăng nhập.
 */

export const LAST_TRIP_KEY = "tap_last_trip_id";
export const ACTIVE_PLAN_KEY = "tap_active_plan";
export const ACTIVE_PROMPT_KEY = "tap_active_prompt";
export const ACTIVE_PHASE_KEY = "tap_active_phase";
export const ACTIVE_SAVED_AT_KEY = "tap_active_saved_at";
export const ACTIVE_OWNER_KEY = "tap_active_owner_id";
export const GUEST_TOKEN_KEY = "tap_guest_token";

/** Mặc định bản nháp có hiệu lực trong 24 giờ kể từ lần cập nhật gần nhất */
export const DRAFT_TTL_MS = 24 * 60 * 60 * 1000;

export interface SavedTripProgress<T = any> {
  plan: T | null;
  prompt: string | null;
  phase: "idle" | "loading" | "done";
  itineraryId: string | null;
  savedAt: number;
  ownerId: string;
  guestToken?: string | null;
}

/** Lấy guest token nếu có */
export function getGuestToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(GUEST_TOKEN_KEY);
}

/** Lưu guest token */
export function saveGuestToken(token: string): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(GUEST_TOKEN_KEY, token);
}

/**
 * Xóa sạch toàn bộ tiến trình lịch trình tạm thời trong localStorage.
 * Được gọi khi đăng xuất, khi hết hạn hoặc khi người dùng bắt đầu chuyến đi mới.
 */
export function clearActiveTripStorage(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(LAST_TRIP_KEY);
    localStorage.removeItem(ACTIVE_PLAN_KEY);
    localStorage.removeItem(ACTIVE_PROMPT_KEY);
    localStorage.removeItem(ACTIVE_PHASE_KEY);
    localStorage.removeItem(ACTIVE_SAVED_AT_KEY);
    localStorage.removeItem(ACTIVE_OWNER_KEY);
    localStorage.removeItem(GUEST_TOKEN_KEY);
  } catch (err) {
    console.warn("Không thể dọn dẹp bộ nhớ tạm lịch trình:", err);
  }
}

/**
 * Lưu tiến trình lịch trình hiện tại kèm thông tin thời gian (timestamp) và chủ sở hữu.
 */
export function saveActiveTripProgress(data: {
  plan?: any;
  prompt?: string;
  phase?: "idle" | "loading" | "done";
  itineraryId?: string | null;
  userId?: string | null;
  guestToken?: string | null;
}): void {
  if (typeof window === "undefined") return;
  try {
    const now = Date.now();
    localStorage.setItem(ACTIVE_SAVED_AT_KEY, String(now));
    localStorage.setItem(ACTIVE_OWNER_KEY, data.userId ?? "guest");

    if (data.guestToken !== undefined) {
      if (data.guestToken) {
        localStorage.setItem(GUEST_TOKEN_KEY, data.guestToken);
      } else {
        localStorage.removeItem(GUEST_TOKEN_KEY);
      }
    }

    if (data.phase !== undefined) {
      localStorage.setItem(ACTIVE_PHASE_KEY, data.phase);
    }
    if (data.prompt !== undefined) {
      localStorage.setItem(ACTIVE_PROMPT_KEY, data.prompt);
    }
    if (data.itineraryId !== undefined) {
      if (data.itineraryId) {
        localStorage.setItem(LAST_TRIP_KEY, data.itineraryId);
      } else {
        localStorage.removeItem(LAST_TRIP_KEY);
      }
    }
    if (data.plan !== undefined) {
      if (data.plan) {
        localStorage.setItem(ACTIVE_PLAN_KEY, JSON.stringify(data.plan));
      } else {
        localStorage.removeItem(ACTIVE_PLAN_KEY);
      }
    }
  } catch (err) {
    console.warn("Không thể lưu tiến trình lịch trình:", err);
  }
}

/**
 * Đọc tiến trình đã lưu trong localStorage và áp dụng các kiểm tra logic:
 * 1. Kiểm tra hết hạn (TTL): nếu quá 24h -> xóa sạch và trả về null.
 * 2. Kiểm tra chủ sở hữu (Owner):
 *    - Nếu bản nháp thuộc về một user cụ thể (khác với currentUserId) -> xóa và trả về null.
 *    - Nếu bản nháp thuộc về "guest" và currentUserId vừa đăng nhập -> tự động chuyển sở hữu cho user.
 */
export function getActiveTripProgress<T = any>(
  currentUserId: string | null
): SavedTripProgress<T> | null {
  if (typeof window === "undefined") return null;

  try {
    const rawSavedAt = localStorage.getItem(ACTIVE_SAVED_AT_KEY);
    const ownerId = localStorage.getItem(ACTIVE_OWNER_KEY) ?? "guest";
    const prompt = localStorage.getItem(ACTIVE_PROMPT_KEY);
    const phase = (localStorage.getItem(ACTIVE_PHASE_KEY) as "idle" | "loading" | "done") ?? "idle";
    const itineraryId = localStorage.getItem(LAST_TRIP_KEY);
    const rawPlan = localStorage.getItem(ACTIVE_PLAN_KEY);

    // Không có dữ liệu gì được lưu
    if (!rawPlan && !prompt && !itineraryId && phase === "idle") {
      return null;
    }

    const savedAt = rawSavedAt ? parseInt(rawSavedAt, 10) : 0;
    const isExpired = savedAt > 0 && Date.now() - savedAt > DRAFT_TTL_MS;

    // 1. Kiểm tra thời gian hết hạn
    if (isExpired) {
      console.info("Tiến trình lịch trình tạm đã hết hạn (quá 24h), tự động làm mới.");
      clearActiveTripStorage();
      return null;
    }

    // 2. Kiểm tra phân quyền chủ sở hữu
    if (ownerId !== "guest") {
      // Dữ liệu thuộc một tài khoản đã đăng nhập trước đó
      if (!currentUserId || currentUserId !== ownerId) {
        console.info("Tiến trình lịch trình thuộc tài khoản khác hoặc người dùng đã đăng xuất, dọn sạch.");
        clearActiveTripStorage();
        return null;
      }
    } else if (currentUserId) {
      // Dữ liệu tạo lúc chưa đăng nhập (guest), nay người dùng đã đăng nhập -> chuyển quyền sở hữu
      localStorage.setItem(ACTIVE_OWNER_KEY, currentUserId);
    }

    let plan: T | null = null;
    if (rawPlan) {
      try {
        plan = JSON.parse(rawPlan) as T;
      } catch (e) {
        console.warn("Lỗi phân tích cú pháp lịch trình đã lưu:", e);
        clearActiveTripStorage();
        return null;
      }
    }

    return {
      plan,
      prompt,
      phase,
      itineraryId,
      savedAt,
      ownerId: currentUserId ?? ownerId,
      guestToken: localStorage.getItem(GUEST_TOKEN_KEY),
    };
  } catch (err) {
    console.warn("Lỗi khi đọc tiến trình lịch trình:", err);
    return null;
  }
}

/**
 * Cập nhật chủ sở hữu của bản nháp đang mở (ví dụ khi user vừa login thành công).
 */
export function updateActiveTripOwner(userId: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (userId) {
      localStorage.setItem(ACTIVE_OWNER_KEY, userId);
    } else {
      localStorage.removeItem(ACTIVE_OWNER_KEY);
    }
  } catch {}
}
