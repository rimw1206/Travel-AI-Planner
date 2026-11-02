import { Router } from "express";
import * as plannerController from "../controllers/plannerController";
import { optionalAuth } from "../middleware/auth";

export const plannerRoutes = Router();

// Pipeline chính: user gửi câu chat tự nhiên → lịch trình hoàn chỉnh.
// optionalAuth: có token → lịch trình gắn cho user đó; không có → guest.
plannerRoutes.post("/generate", optionalAuth, plannerController.generate);

// SSE streaming: emit tung buoc pipeline theo thoi gian thuc
plannerRoutes.post("/stream", optionalAuth, plannerController.generateStream);

// Bóc tách intent qua model (model1.ipynb chỉ có /chat → extractor tự fallback heuristic)
plannerRoutes.post("/extract", plannerController.extract);

// Trạng thái hệ thống & LLM liveness
plannerRoutes.get("/status", plannerController.getStatus);

// Chat có context Database + thực thi EditIntent (cần optionalAuth để kiểm tra chủ lịch trình)
plannerRoutes.post("/chat", optionalAuth, plannerController.chat);

// Recommendation Engine (không cần LLM)
plannerRoutes.post("/recommend", plannerController.recommend);

// Preset weights
plannerRoutes.get("/presets", plannerController.getPresets);

// So sánh nhiều bộ weight
plannerRoutes.post("/compare-weights", plannerController.compareWeights);
