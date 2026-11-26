import { Router } from "express";
import * as authController from "../controllers/authController";
import { requireAuth, optionalAuth } from "../middleware/auth";
import { createRateLimit } from "../middleware/rateLimit";

export const authRoutes = Router();

// Chống brute-force: giới hạn theo IP và theo từng email (cửa sổ 15 phút)
const loginByIp = createRateLimit({
  keyPrefix: "login-ip",
  windowMs: 15 * 60_000,
  max: 50,
  message: "Quá nhiều yêu cầu đăng nhập từ máy này — thử lại sau ít phút.",
});
const loginByEmail = createRateLimit({
  keyPrefix: "login-email",
  windowMs: 15 * 60_000,
  max: 10,
  keySuffix: (req) => String(req.body?.email ?? ""),
  message:
    "Sai mật khẩu quá nhiều lần cho email này — thử lại sau ít phút.",
});
const registerByIp = createRateLimit({
  keyPrefix: "register-ip",
  windowMs: 15 * 60_000,
  max: 10,
  message: "Quá nhiều yêu cầu đăng ký từ máy này — thử lại sau ít phút.",
});

// Đăng ký tài khoản mới → trả token + user
authRoutes.post("/register", registerByIp, authController.register);

// Đăng nhập → trả token + user
authRoutes.post("/login", loginByIp, loginByEmail, authController.login);

// Thông tin người dùng hiện tại (cần header Authorization: Bearer <token>)
authRoutes.get("/me", requireAuth, authController.me);

// Gửi mã OTP xác thực email và link kích hoạt
authRoutes.post("/send-verify-otp", requireAuth, authController.sendVerifyOtp);

// Xác thực email qua mã OTP hoặc qua Token link
authRoutes.post("/verify-email", optionalAuth, authController.verifyEmail);
authRoutes.get("/verify-email", optionalAuth, (req, res, next) => {
  // Chuyển query token thành body để tái sử dụng verifyEmail
  req.body = { ...req.body, token: req.query.token, email: req.query.email };
  authController.verifyEmail(req, res, next);
});

// Quên mật khẩu → gửi email đặt lại
const forgotByIp = createRateLimit({
  keyPrefix: "forgot-ip",
  windowMs: 15 * 60_000,
  max: 5,
  message: "Quá nhiều yêu cầu đặt lại mật khẩu — thử lại sau ít phút.",
});
authRoutes.post("/forgot-password", forgotByIp, authController.forgotPassword);

// Đặt lại mật khẩu bằng token trong link email
authRoutes.post("/reset-password", authController.resetPassword);

// Đổi mật khẩu (cần đăng nhập)
authRoutes.post("/change-password", requireAuth, authController.changePassword);
