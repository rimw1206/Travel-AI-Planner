import { Router } from "express";
import * as postController from "../controllers/postController";
import { requireAuth, optionalAuth } from "../middleware/auth";

export const postRoutes = Router();

// Bảng tin cộng đồng — đọc công khai (optionalAuth để biết likedByMe),
// đăng bài / thích / bình luận cần đăng nhập
postRoutes.get("/posts", optionalAuth, postController.listPosts);
postRoutes.get("/posts/:id", optionalAuth, postController.getPost);
postRoutes.post("/posts", requireAuth, postController.createPost);
postRoutes.post("/posts/:id/like", requireAuth, postController.likePost);
postRoutes.get("/posts/:id/comments", postController.listComments);
postRoutes.post("/posts/:id/comments", requireAuth, postController.createComment);
