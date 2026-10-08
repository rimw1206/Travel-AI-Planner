import { Request, Response, NextFunction } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "../db/prismaClient";
import { signToken, AuthUser } from "../middleware/auth";

const registerSchema = z.object({
  email: z.string().email("Email không hợp lệ"),
  password: z.string().min(8, "Mật khẩu cần ít nhất 8 ký tự").max(72),
  name: z.string().trim().min(1, "Tên không được để trống").max(60).optional(),
});

const loginSchema = z.object({
  email: z.string().email("Email không hợp lệ"),
  password: z.string().min(1, "Vui lòng nhập mật khẩu"),
});

/** POST /api/auth/register — tạo tài khoản, trả token + user */
export const register = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ" });
    }
    const { email, password, name } = parsed.data;

    const existing = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
    if (existing) {
      return res.status(409).json({ error: "Email đã được đăng ký" });
    }

    const user = await prisma.user.create({
      data: {
        email: email.toLowerCase(),
        name: name ?? email.split("@")[0],
        passwordHash: await bcrypt.hash(password, 10),
        role: "USER",
      },
    });

    const authUser: AuthUser = { id: user.id, email: user.email, name: user.name, role: user.role };
    res.status(201).json({
      data: { token: signToken(authUser), user: { id: user.id, email: user.email, name: user.name, role: user.role } },
    });
  } catch (error) {
    next(error);
  }
};

/** POST /api/auth/login — xác thực, trả token + user */
export const login = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ" });
    }
    const { email, password } = parsed.data;

    const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
    if (!user?.passwordHash || !(await bcrypt.compare(password, user.passwordHash))) {
      return res.status(401).json({ error: "Email hoặc mật khẩu không đúng" });
    }
    // Kiểm tra khóa tài khoản SAU khi xác thực mật khẩu (không lộ trạng thái khi sai mật khẩu)
    if (user.disabled) {
      return res
        .status(403)
        .json({ error: "Tài khoản đã bị khóa — liên hệ quản trị viên để mở khóa." });
    }

    const authUser: AuthUser = { id: user.id, email: user.email, name: user.name, role: user.role };
    res.json({
      data: { token: signToken(authUser), user: { id: user.id, email: user.email, name: user.name, role: user.role } },
    });
  } catch (error) {
    next(error);
  }
};

/** GET /api/auth/me — thông tin người dùng hiện tại (cần requireAuth) */
export const me = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        disabled: true,
        createdAt: true,
      },
    });
    if (!user) {
      return res.status(404).json({ error: "Không tìm thấy tài khoản" });
    }
    res.json({ data: user });
  } catch (error) {
    next(error);
  }
};
