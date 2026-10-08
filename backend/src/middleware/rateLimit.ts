import { Request, Response, NextFunction } from "express";

/**
 * Rate limiter in-memory (fixed window) — không cần dependency ngoài.
 *
 * Giới hạn cho từng tổ hợp key (vd: IP, IP+email). Phù hợp cho app chạy
 * single-process (dev/demo); nếu scale nhiều instance thì thay bằng
 * store bên ngoài (Redis) — ghi chú trong README.
 */

interface Bucket {
  count: number;
  resetAt: number;
}

export interface RateLimitOptions {
  /** Tên định danh bộ đếm (phân biệt các limiter khác nhau) */
  keyPrefix: string;
  /** Cửa sổ tính (ms) */
  windowMs: number;
  /** Số request tối đa trong cửa sổ */
  max: number;
  /** Khóa phụ tùy chọn — vd ghép email để đếm theo từng tài khoản */
  keySuffix?: (req: Request) => string | undefined;
  /** Thông báo trả về khi vượt giới hạn */
  message?: string;
}

export function createRateLimit(options: RateLimitOptions) {
  const buckets = new Map<string, Bucket>();

  // Dọn bucket hết hạn định kỳ; unref để không giữ process sống
  const timer = setInterval(
    () => {
      const now = Date.now();
      for (const [key, bucket] of buckets) {
        if (bucket.resetAt <= now) buckets.delete(key);
      }
    },
    Math.max(options.windowMs, 60_000)
  );
  timer.unref?.();

  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip ?? req.socket.remoteAddress ?? "unknown";
    const suffix = options.keySuffix?.(req) ?? "";
    const key = `${options.keyPrefix}|${ip}|${suffix.toLowerCase()}`;
    const now = Date.now();

    let bucket = buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + options.windowMs };
      buckets.set(key, bucket);
    }
    bucket.count += 1;

    if (bucket.count > options.max) {
      const retryAfterSec = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
      res.setHeader("Retry-After", String(retryAfterSec));
      return res.status(429).json({
        error:
          options.message ??
          `Quá nhiều yêu cầu — thử lại sau ${retryAfterSec} giây.`,
      });
    }

    next();
  };
}
