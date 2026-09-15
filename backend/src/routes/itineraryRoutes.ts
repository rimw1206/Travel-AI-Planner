import { Router } from "express";
import { createItinerary } from "../controllers/itineraryController";

export const itineraryRoutes = Router();

itineraryRoutes.post("/", createItinerary);
