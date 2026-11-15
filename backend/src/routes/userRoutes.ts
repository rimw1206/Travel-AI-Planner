import { Router } from "express";
import * as userController from "../controllers/userController";
import { requireAuth } from "../middleware/auth";

export const userRoutes = Router();

// Lấy thông tin hồ sơ người dùng + thống kê
userRoutes.get("/profile", requireAuth, userController.getProfile);

// Cập nhật thông tin cơ bản (họ tên)
userRoutes.put("/profile", requireAuth, userController.updateProfile);

// Cập nhật trọng số AI & sở thích cá nhân
userRoutes.put("/preferences", requireAuth, userController.updatePreferences);
