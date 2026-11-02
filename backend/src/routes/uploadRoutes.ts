import { Router } from "express";
import { upload, uploadImage, uploadImages } from "../controllers/uploadController";
import { requireAuth } from "../middleware/auth";

export const uploadRoutes = Router();

// Upload một ảnh
uploadRoutes.post(
  "/upload/image",
  requireAuth,
  upload.single("image"),
  uploadImage
);

// Upload nhiều ảnh cùng lúc (field name: "images", tối đa 8 file)
uploadRoutes.post(
  "/upload/images",
  requireAuth,
  upload.array("images", 8),
  uploadImages
);
