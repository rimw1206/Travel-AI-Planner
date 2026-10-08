import { Router } from "express";
import * as reviewController from "../controllers/reviewController";
import { requireAuth, optionalAuth } from "../middleware/auth";

export const reviewRoutes = Router();

// Đánh giá theo địa điểm — public đọc (chỉ approved, optionalAuth để biết votedByMe),
// đăng nhập mới gửi được (mỗi user1 đánh giá/địa điểm)
reviewRoutes.get("/places/:placeId/reviews", optionalAuth, reviewController.listPlaceReviews);
reviewRoutes.post("/places/:placeId/reviews", requireAuth, reviewController.createReview);

// Vote "hữu ích" — mỗi user1 lần, cần đăng nhập
reviewRoutes.post("/reviews/:id/helpful", requireAuth, reviewController.markHelpful);
