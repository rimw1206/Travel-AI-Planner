import express from "express";
import cors from "cors";
import { placeRoutes } from "./routes/destinationRoutes";
import { mapRoutes } from "./routes/mapRoutes";
import { plannerRoutes } from "./routes/plannerRoutes";
import { tripRoutes } from "./routes/tripRoutes";

export const app = express();

app.use(cors());
app.use(express.json());

app.get("/health", (_req, res) => res.json({ ok: true }));
app.use("/api/destinations", placeRoutes);
app.use("/api/map", mapRoutes);
app.use("/api/planner", plannerRoutes);
app.use("/api/trips", tripRoutes);
