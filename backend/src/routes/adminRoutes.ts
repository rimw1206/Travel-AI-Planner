import { Router } from "express";
import * as reviewController from "../controllers/reviewController";
import * as adminUserController from "../controllers/adminUserController";
import { requireAdmin } from "../middleware/auth";

/** Các endpoint quản trị — toàn bộ bắt buộc role ADMIN */
export const adminRoutes = Router();

// Moderation đánh giá
adminRoutes.get("/reviews", requireAdmin, reviewController.adminListReviews);
adminRoutes.patch("/reviews/:id/status", requireAdmin, reviewController.adminSetReviewStatus);

// Quản lý người dùng: danh sách + đổi vai trò / khóa tài khoản
adminRoutes.get("/users", requireAdmin, adminUserController.listUsers);
adminRoutes.patch("/users/:id", requireAdmin, adminUserController.updateUser);
