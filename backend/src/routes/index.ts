import { Router } from "express";
import { itineraryRoutes } from "./itineraryRoutes";

export const routes = Router();

routes.use("/itineraries", itineraryRoutes);
