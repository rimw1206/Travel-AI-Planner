import { Request, Response, NextFunction } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "../db/prismaClient";
import { signToken, signVerificationToken, verifyVerificationToken, AuthUser, userFromRequest } from "../middleware/auth";
import { sendVerificationEmail, sendResetPasswordEmail, isEmailConfigured } from "../services/emailService";
import crypto from "crypto";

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
      message:
        "Đăng ký thành công! Bạn có thể vào trang Hồ sơ cá nhân để xác thực email bất cứ lúc nào nhằm mở khóa quyền đăng bài cộng đồng, đánh giá địa điểm và bình luận.",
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

/** POST /api/auth/send-verify-otp — gửi mã xác thực & link qua email thật (cần requireAuth) */
export const sendVerifyOtp = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: { id: true, email: true, name: true, isEmailVerified: true },
    });

    if (!user) {
      return res.status(404).json({ error: "Không tìm thấy tài khoản" });
    }

    if (user.isEmailVerified) {
      return res.status(400).json({ error: "Email của bạn đã được xác thực trước đó." });
    }

    // Sinh mã ngẫu nhiên 6 chữ số và token xác thực 24 giờ
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 giờ
    const token = signVerificationToken(user.id, user.email);

    await prisma.user.update({
      where: { id: user.id },
      data: {
        verifyOtp: otp,
        verifyOtpExpiresAt: expiresAt,
      },
    });

    const emailResult = await sendVerificationEmail(user.email, user.name, otp, token);

    res.json({
      message: emailResult.message || `Đã gửi mã xác thực và link kích hoạt đến email ${user.email}.`,
      emailConfigured: isEmailConfigured(),
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/auth/verify-email — xác thực email bằng mã OTP 6 số HOẶC token trong link email
 * Hỗ trợ cả người dùng đã đăng nhập hoặc bấm link trực tiếp từ email (token)
 */
export const verifyEmail = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { otp, token, email } = req.body;

    // 1. Trường hợp xác thực bằng Token (bấm link trong email)
    if (token && typeof token === "string") {
      const payload = verifyVerificationToken(token.trim());
      if (!payload) {
        return res.status(400).json({ error: "Liên kết xác thực không hợp lệ hoặc đã hết hạn (quá 24 giờ). Vui lòng yêu cầu gửi lại." });
      }

      const user = await prisma.user.findUnique({
        where: { id: payload.sub },
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          isEmailVerified: true,
          disabled: true,
        },
      });

      if (!user) {
        return res.status(404).json({ error: "Không tìm thấy tài khoản tương ứng với liên kết này." });
      }

      if (user.disabled) {
        return res.status(403).json({ error: "Tài khoản này đã bị khóa." });
      }

      // Đánh dấu đã xác thực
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
        },
      });

      const authUser: AuthUser = {
        id: updated.id,
        email: updated.email,
        name: updated.name,
        role: updated.role,
        isEmailVerified: true,
      };

      return res.json({
        message: "Xác thực email thành công! Bạn hiện có đầy đủ quyền đăng bài, đánh giá và bình luận.",
        data: {
          token: signToken(authUser),
          user: updated,
        },
      });
    }

    // 2. Trường hợp xác thực bằng mã OTP 6 số
    if (!otp || typeof otp !== "string" || otp.trim().length !== 6) {
      return res.status(400).json({ error: "Vui lòng nhập đúng mã xác thực 6 chữ số hoặc cung cấp token hợp lệ." });
    }

    // Tìm user: từ req.user (nếu có token bearer) HOẶC từ email truyền vào
    let targetUserId = req.user?.id;
    if (!targetUserId && email && typeof email === "string") {
      const found = await prisma.user.findUnique({
        where: { email: email.trim().toLowerCase() },
        select: { id: true },
      });
      targetUserId = found?.id;
    }

    if (!targetUserId) {
      return res.status(400).json({ error: "Vui lòng đăng nhập hoặc cung cấp email để xác thực OTP." });
    }

    const user = await prisma.user.findUnique({
      where: { id: targetUserId },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        isEmailVerified: true,
        verifyOtp: true,
        verifyOtpExpiresAt: true,
        disabled: true,
      },
    });

    if (!user) {
      return res.status(404).json({ error: "Không tìm thấy tài khoản" });
    }

    if (user.disabled) {
      return res.status(403).json({ error: "Tài khoản này đã bị khóa." });
    }

    if (user.isEmailVerified) {
      return res.json({
        message: "Email của bạn đã được xác thực trước đó.",
        data: {
          token: signToken({
            id: user.id,
            email: user.email,
            name: user.name,
            role: user.role,
            isEmailVerified: true,
          }),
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
      return res.status(400).json({ error: "Mã xác thực đã hết hạn. Vui lòng yêu cầu mã mới." });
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

// ─── Quên mật khẩu ────────────────────────────────────────────────────────────

/**
 * POST /api/auth/forgot-password
 * Nhận email → tạo reset token (1 giờ) lưu hash vào verifyOtp → gửi link qua email
 * Luôn trả 200 để tránh lộ email tồn tại hay không.
 */
export const forgotPassword = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const schema = z.object({ email: z.string().email("Email không hợp lệ") });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Email không hợp lệ" });
    }
    const email = parsed.data.email.toLowerCase();

    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true, email: true, name: true, disabled: true },
    });

    // Luôn trả 200 (không lộ email có tồn tại không)
    const SUCCESS_MSG = "Nếu email này tồn tại trong hệ thống, chúng tôi đã gửi hướng dẫn đặt lại mật khẩu. Vui lòng kiểm tra hộp thư (kể cả thư rác).";

    if (!user || user.disabled) {
      return res.json({ message: SUCCESS_MSG });
    }

    // Tạo token ngẫu nhiên 32 bytes, lưu hash SHA-256 vào verifyOtp (tái dụng cột sẵn có)
    const rawToken = crypto.randomBytes(32).toString("hex");
    const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 giờ

    await prisma.user.update({
      where: { id: user.id },
      data: {
        verifyOtp: `RESET:${tokenHash}`,
        verifyOtpExpiresAt: expiresAt,
      },
    });

    // Gửi email chứa rawToken (không lưu raw vào DB)
    await sendResetPasswordEmail(user.email, user.name, rawToken);

    return res.json({ message: SUCCESS_MSG });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/auth/reset-password
 * Nhận { token, email, newPassword } → xác minh token → đặt lại mật khẩu
 */
export const resetPassword = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const schema = z.object({
      token: z.string().min(1),
      email: z.string().email(),
      newPassword: z.string().min(8, "Mật khẩu mới cần ít nhất 8 ký tự").max(72),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ" });
    }
    const { token, email, newPassword } = parsed.data;

    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase() },
      select: { id: true, verifyOtp: true, verifyOtpExpiresAt: true, disabled: true },
    });

    const INVALID_MSG = "Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn. Vui lòng yêu cầu lại.";

    if (!user || user.disabled) {
      return res.status(400).json({ error: INVALID_MSG });
    }

    if (!user.verifyOtp?.startsWith("RESET:") || !user.verifyOtpExpiresAt) {
      return res.status(400).json({ error: INVALID_MSG });
    }

    if (new Date() > user.verifyOtpExpiresAt) {
      return res.status(400).json({ error: "Liên kết đặt lại mật khẩu đã hết hạn (1 giờ). Vui lòng yêu cầu lại." });
    }

    // Kiểm tra hash token
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const storedHash = user.verifyOtp.replace("RESET:", "");
    if (tokenHash !== storedHash) {
      return res.status(400).json({ error: INVALID_MSG });
    }

    // Đặt lại mật khẩu và xóa token
    await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash: await bcrypt.hash(newPassword, 10),
        verifyOtp: null,
        verifyOtpExpiresAt: null,
      },
    });

    return res.json({ message: "Mật khẩu đã được đặt lại thành công! Bạn có thể đăng nhập bằng mật khẩu mới." });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/auth/change-password  (cần requireAuth)
 * Nhận { currentPassword, newPassword } → xác minh mật khẩu hiện tại → cập nhật mới
 */
export const changePassword = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const schema = z.object({
      currentPassword: z.string().min(1, "Vui lòng nhập mật khẩu hiện tại"),
      newPassword: z.string().min(8, "Mật khẩu mới cần ít nhất 8 ký tự").max(72),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ" });
    }
    const { currentPassword, newPassword } = parsed.data;

    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: { id: true, passwordHash: true },
    });

    if (!user?.passwordHash) {
      return res.status(400).json({ error: "Tài khoản này chưa có mật khẩu." });
    }

    const isMatch = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({ error: "Mật khẩu hiện tại không đúng." });
    }

    if (currentPassword === newPassword) {
      return res.status(400).json({ error: "Mật khẩu mới phải khác mật khẩu hiện tại." });
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: await bcrypt.hash(newPassword, 10) },
    });

    return res.json({ message: "Đổi mật khẩu thành công!" });
  } catch (error) {
    next(error);
  }
};
