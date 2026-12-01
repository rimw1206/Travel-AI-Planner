import { Router } from "express";
import * as reviewController from "../controllers/reviewController";
import * as adminUserController from "../controllers/adminUserController";
import * as adminStatsController from "../controllers/adminStatsController";
import * as adminSettingsController from "../controllers/adminSettingsController";
import * as adminPostController from "../controllers/adminPostController";
import { requireAdmin } from "../middleware/auth";

/** Các endpoint quản trị — toàn bộ bắt buộc role ADMIN */
export const adminRoutes = Router();

// Dashboard: số liệu tổng quan + toàn bộ lịch trình của mọi người dùng
adminRoutes.get("/stats", requireAdmin, adminStatsController.getStats);
adminRoutes.get("/trips", requireAdmin, adminStatsController.listTrips);

// Moderation đánh giá
adminRoutes.get("/reviews", requireAdmin, reviewController.adminListReviews);
adminRoutes.patch("/reviews/:id/status", requireAdmin, reviewController.adminSetReviewStatus);
adminRoutes.delete("/reviews/:id", requireAdmin, reviewController.deleteReview);

// Quản lý người dùng: danh sách + đổi vai trò / khóa tài khoản
adminRoutes.get("/users", requireAdmin, adminUserController.listUsers);
adminRoutes.patch("/users/:id", requireAdmin, adminUserController.updateUser);

// Quản lý bài viết cộng đồng & bình luận
adminRoutes.get("/posts", requireAdmin, adminPostController.listPosts);
adminRoutes.patch("/posts/:id/feature", requireAdmin, adminPostController.toggleFeaturePost);
adminRoutes.delete("/posts/:id", requireAdmin, adminPostController.deletePost);
adminRoutes.get("/posts/:id/comments", requireAdmin, adminPostController.listPostComments);
adminRoutes.delete("/comments/:id", requireAdmin, adminPostController.deleteComment);

// Cấu hình hệ thống
adminRoutes.get("/settings", requireAdmin, adminSettingsController.getSettings);
adminRoutes.put("/settings", requireAdmin, adminSettingsController.updateSettings);
