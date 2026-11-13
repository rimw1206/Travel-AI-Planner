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

    const authUser: AuthUser = {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      isEmailVerified: user.isEmailVerified,
    };
    res.status(201).json({
      data: {
        token: signToken(authUser),
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          isEmailVerified: user.isEmailVerified,
        },
      },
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

    const authUser: AuthUser = {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      isEmailVerified: user.isEmailVerified,
    };
    res.json({
      data: {
        token: signToken(authUser),
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          isEmailVerified: user.isEmailVerified,
        },
      },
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
        isEmailVerified: true,
        preferences: true,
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

/** POST /api/auth/send-verify-otp — gửi mã xác thực 6 số (cần requireAuth) */
export const sendVerifyOtp = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: { id: true, email: true, isEmailVerified: true },
    });

    if (!user) {
      return res.status(404).json({ error: "Không tìm thấy tài khoản" });
    }

    if (user.isEmailVerified) {
      return res.status(400).json({ error: "Email của bạn đã được xác thực trước đó." });
    }

    // Sinh mã ngẫu nhiên 6 chữ số
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 phút

    await prisma.user.update({
      where: { id: user.id },
      data: {
        verifyOtp: otp,
        verifyOtpExpiresAt: expiresAt,
      },
    });

    console.log(`[AUTH-OTP] Mã xác thực cho ${user.email}: ${otp}`);

    res.json({
      message: `Mã xác thực 6 số đã được tạo (hết hạn sau 10 phút).`,
      // devOtp trả về để thuận tiện test demo khi chưa gắn dịch vụ gửi mail SMTP thực tế
      devOtp: otp,
    });
  } catch (error) {
    next(error);
  }
};

/** POST /api/auth/verify-email — xác thực mã OTP (cần requireAuth) */
export const verifyEmail = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { otp } = req.body;
    if (!otp || typeof otp !== "string" || otp.trim().length !== 6) {
      return res.status(400).json({ error: "Vui lòng nhập đúng mã xác thực 6 chữ số." });
    }

    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        isEmailVerified: true,
        verifyOtp: true,
        verifyOtpExpiresAt: true,
        preferences: true,
      },
    });

    if (!user) {
      return res.status(404).json({ error: "Không tìm thấy tài khoản" });
    }

    if (user.isEmailVerified) {
      return res.json({
        message: "Email đã được xác thực thành công.",
        data: {
          user: {
            id: user.id,
            email: user.email,
            name: user.name,
            role: user.role,
            isEmailVerified: true,
          },
        },
      });
    }

    if (!user.verifyOtp || !user.verifyOtpExpiresAt) {
      return res.status(400).json({ error: "Chưa có mã xác thực nào được gửi. Vui lòng bấm 'Gửi mã xác thực' trước." });
    }

    if (new Date() > user.verifyOtpExpiresAt) {
      return res.status(400).json({ error: "Mã xác thực đã hết hạn (quá 10 phút). Vui lòng yêu cầu mã mới." });
    }

    if (user.verifyOtp !== otp.trim()) {
      return res.status(400).json({ error: "Mã xác thực không chính xác." });
    }

    // Cập nhật đã xác thực
    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        isEmailVerified: true,
        verifyOtp: null,
        verifyOtpExpiresAt: null,
      },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        isEmailVerified: true,
        preferences: true,
      },
    });

    const authUser: AuthUser = {
      id: updated.id,
      email: updated.email,
      name: updated.name,
      role: updated.role,
      isEmailVerified: true,
    };

    res.json({
      message: "Xác thực email thành công! Bạn hiện có thể bình luận và đánh giá địa điểm.",
      data: {
        token: signToken(authUser),
        user: updated,
      },
    });
  } catch (error) {
    next(error);
  }
};
