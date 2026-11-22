import express from "express";
import cors from "cors";
import { placeRoutes } from "./routes/destinationRoutes";
import { mapRoutes } from "./routes/mapRoutes";
import { plannerRoutes } from "./routes/plannerRoutes";
import { tripRoutes } from "./routes/tripRoutes";
import { authRoutes } from "./routes/authRoutes";
import { reviewRoutes } from "./routes/reviewRoutes";
import { postRoutes } from "./routes/postRoutes";
import { adminRoutes } from "./routes/adminRoutes";
import { uploadRoutes } from "./routes/uploadRoutes";
import { userRoutes } from "./routes/userRoutes";
import { notificationRoutes } from "./routes/notificationRoutes";
import path from "path";

export const app = express();

app.use(cors());
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ limit: "50mb", extended: true }));

app.get("/health", (_req, res) => res.json({ ok: true }));
app.use("/api/auth", authRoutes);
app.use("/api/user", userRoutes);
app.use("/api/destinations", placeRoutes);
app.use("/api/map", mapRoutes);
app.use("/api/planner", plannerRoutes);
app.use("/api/trips", tripRoutes);
app.use("/api", reviewRoutes); // /api/places/:placeId/reviews, /api/reviews/:id/helpful
app.use("/api", postRoutes); // /api/posts
app.use("/api/notifications", notificationRoutes);
app.use("/api/admin", adminRoutes); // moderation (requireAdmin)
app.use("/api", uploadRoutes); // /api/upload/image, /api/upload/images
// Serve static uploaded images: GET /uploads/:filename
app.use("/uploads", express.static(path.join(process.cwd(), "public", "uploads")));

// Error handling middleware
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (err.type === "entity.too.large" || err.status === 413) {
    return res.status(413).json({
      error: "Dung lượng dữ liệu tải lên quá lớn. Vui lòng chọn ảnh có kích thước nhỏ hơn.",
    });
  }
  return res.status(err.status || 500).json({
    error: err.message || "Đã xảy ra lỗi máy chủ.",
  });
});

