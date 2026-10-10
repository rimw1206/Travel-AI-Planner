import { Router } from "express";
import * as plannerController from "../controllers/plannerController";

export const plannerRoutes = Router();

// Pipeline chính: user gửi câu chat tự nhiên → lịch trình hoàn chỉnh
plannerRoutes.post("/generate", plannerController.generate);

// Trạng thái hệ thống & LLM liveness
plannerRoutes.get("/status", plannerController.getStatus);

// Chat có context Database
plannerRoutes.post("/chat", plannerController.chat);

// Recommendation Engine (không cần LLM)
plannerRoutes.post("/recommend", plannerController.recommend);

// Preset weights
plannerRoutes.get("/presets", plannerController.getPresets);

// So sánh nhiều bộ weight
plannerRoutes.post("/compare-weights", plannerController.compareWeights);
