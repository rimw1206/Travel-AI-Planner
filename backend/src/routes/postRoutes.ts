import { Router } from "express";
import * as postController from "../controllers/postController";
import { requireAuth, optionalAuth, requireVerifiedEmail } from "../middleware/auth";

export const postRoutes = Router();

// Bảng tin cộng đồng — đọc công khai (optionalAuth để biết likedByMe),
// đăng bài / thích cần đăng nhập, bình luận yêu cầu đã xác thực email
postRoutes.get("/posts", optionalAuth, postController.listPosts);
postRoutes.get("/posts/:id", optionalAuth, postController.getPost);
postRoutes.post("/posts", requireAuth, postController.createPost);
postRoutes.delete("/posts/:id", requireAuth, postController.deletePost);
postRoutes.post("/posts/:id/like", requireAuth, postController.likePost);
postRoutes.get("/posts/:id/comments", optionalAuth, postController.listComments);
postRoutes.post("/posts/:id/comments", requireVerifiedEmail, postController.createComment);
postRoutes.post("/posts/:postId/comments/:commentId/like", requireAuth, postController.likeComment);
postRoutes.post("/comments/:id/like", requireAuth, postController.likeComment);
postRoutes.delete("/posts/:postId/comments/:commentId", requireAuth, postController.deleteComment);
postRoutes.delete("/comments/:id", requireAuth, postController.deleteComment);
