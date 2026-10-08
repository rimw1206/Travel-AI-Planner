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

export const app = express();

app.use(cors());
app.use(express.json());

app.get("/health", (_req, res) => res.json({ ok: true }));
app.use("/api/auth", authRoutes);
app.use("/api/destinations", placeRoutes);
app.use("/api/map", mapRoutes);
app.use("/api/planner", plannerRoutes);
app.use("/api/trips", tripRoutes);
app.use("/api", reviewRoutes); // /api/places/:placeId/reviews, /api/reviews/:id/helpful
app.use("/api", postRoutes); // /api/posts
app.use("/api/admin", adminRoutes); // moderation (requireAdmin)
