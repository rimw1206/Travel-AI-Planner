import { Router } from "express";
import * as notificationController from "../controllers/notificationController";
import { requireAuth } from "../middleware/auth";

export const notificationRoutes = Router();

notificationRoutes.get("/", requireAuth, notificationController.listNotifications);
notificationRoutes.patch("/read-all", requireAuth, notificationController.markAllAsRead);
notificationRoutes.patch("/:id/read", requireAuth, notificationController.markAsRead);
