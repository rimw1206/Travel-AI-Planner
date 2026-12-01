import { Router } from "express";
import * as reviewController from "../controllers/reviewController";
import { requireAuth, optionalAuth, requireVerifiedEmail } from "../middleware/auth";

export const reviewRoutes = Router();

// Đánh giá theo địa điểm — public đọc (chỉ approved, optionalAuth để biết votedByMe),
// chỉ email đã xác thực mới gửi được đánh giá
reviewRoutes.get("/places/:placeId/reviews", optionalAuth, reviewController.listPlaceReviews);
reviewRoutes.post("/places/:placeId/reviews", requireVerifiedEmail, reviewController.createReview);

// Vote "hữu ích" — mỗi user1 lần, cần đăng nhập
reviewRoutes.post("/reviews/:id/helpful", requireAuth, reviewController.markHelpful);

// Xóa đánh giá — tác giả hoặc ADMIN
reviewRoutes.delete("/reviews/:id", requireAuth, reviewController.deleteReview);
