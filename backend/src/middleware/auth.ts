import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env";
import { prisma } from "../db/prismaClient";

/** Thông tin người dùng gắn vào req.user sau khi verify token */
export interface AuthUser {
  id: string;
  email: string;
  name: string | null;
  role: "USER" | "ADMIN";
  isEmailVerified?: boolean;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export interface TokenPayload extends jwt.JwtPayload {
  sub: string;
  email: string;
  name?: string | null;
  role: "USER" | "ADMIN";
  isEmailVerified?: boolean;
}

/** Cấp token cho người dùng — hạn 7 ngày */
export function signToken(user: AuthUser): string {
  return jwt.sign(
    {
      email: user.email,
      name: user.name,
      role: user.role,
      isEmailVerified: Boolean(user.isEmailVerified),
    },
    env.jwtSecret,
    { subject: user.id, expiresIn: "7d" }
  );
}

/** Cấp token xác thực email gửi trong link kích hoạt — hạn 24 giờ */
export function signVerificationToken(userId: string, email: string): string {
  return jwt.sign(
    { sub: userId, email: email.toLowerCase(), purpose: "email_verification" },
    env.jwtSecret,
    { expiresIn: "24h" }
  );
}

/** Giải mã và kiểm tra token xác thực email */
export function verifyVerificationToken(token: string): { sub: string; email: string } | null {
  try {
    const payload = jwt.verify(token, env.jwtSecret) as any;
    if (payload && payload.purpose === "email_verification" && payload.sub && payload.email) {
      return { sub: payload.sub, email: payload.email };
    }
  } catch {
    return null;
  }
  return null;
}

/** Trích user từ header `Authorization: Bearer <token>`; null nếu không có/không hợp lệ */
export function userFromRequest(req: Request): AuthUser | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) return null;
  try {
    const payload = jwt.verify(header.slice(7), env.jwtSecret) as TokenPayload;
    if (!payload.sub) return null;
    return {
      id: payload.sub,
      email: payload.email,
      name: payload.name ?? null,
      role: payload.role ?? "USER",
      isEmailVerified: Boolean(payload.isEmailVerified),
    };
  } catch {
    return null;
  }
}

/** Bắt buộc đăng nhập — 401 nếu thiếu/sai token */
export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const user = userFromRequest(req);
  if (!user) {
    return res.status(401).json({ error: "Chưa đăng nhập hoặc phiên đã hết hạn" });
  }
  req.user = user;
  next();
}

/** Bắt buộc email đã xác thực — 401 nếu chưa login, 403 nếu email chưa xác thực */
export async function requireVerifiedEmail(req: Request, res: Response, next: NextFunction) {
  const user = userFromRequest(req);
  if (!user) {
    return res.status(401).json({ error: "Chưa đăng nhập hoặc phiên đã hết hạn" });
  }
  req.user = user;

  // Kiểm tra trực tiếp từ DB để đảm bảo trạng thái mới nhất
  const dbUser = await prisma.user.findUnique({
    where: { id: user.id },
    select: { isEmailVerified: true },
  });

  if (!dbUser?.isEmailVerified) {
    return res.status(403).json({
      code: "EMAIL_NOT_VERIFIED",
      error: "Bạn cần xác thực email trước khi thực hiện hành động này.",
    });
  }

  req.user.isEmailVerified = true;
  next();
}

/** Gắn user vào req nếu có token hợp lệ, nhưng không chặn request */
export function optionalAuth(req: Request, _res: Response, next: NextFunction) {
  const user = userFromRequest(req);
  if (user) req.user = user;
  next();
}

/** Bắt buộc đăng nhập + role ADMIN — 401 nếu chưa login, 403 nếu không phải admin */
export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const user = userFromRequest(req);
  if (!user) {
    return res.status(401).json({ error: "Chưa đăng nhập hoặc phiên đã hết hạn" });
  }
  if (user.role !== "ADMIN") {
    return res.status(403).json({ error: "Cần quyền quản trị viên" });
  }
  req.user = user;
  next();
}

/** Cấp token chứng nhận quyền sở hữu chuyến đi cho khách vãng lai (hạn 30 ngày) */
export function signGuestTripToken(itineraryId: string): string {
  return jwt.sign(
    { itineraryId, role: "GUEST" },
    env.jwtSecret,
    { expiresIn: "30d" }
  );
}

/** Kiểm tra guest token có quyền thao tác trên itineraryId này không */
export function verifyGuestTripToken(req: Request, itineraryId: string): boolean {
  const token =
    (req.headers["x-guest-token"] as string) ||
    (req.body?.guestToken as string) ||
    (req.query?.guestToken as string);
  if (!token) return false;
  try {
    const payload = jwt.verify(token, env.jwtSecret) as any;
    return Boolean(payload && payload.role === "GUEST" && payload.itineraryId === itineraryId);
  } catch {
    return false;
  }
}
