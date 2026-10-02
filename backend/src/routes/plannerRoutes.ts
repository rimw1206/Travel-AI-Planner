import { Router } from 'express';
import * as plannerController from '../controllers/plannerController';

export const plannerRoutes = Router();

plannerRoutes.post('/recommend', plannerController.recommend);
plannerRoutes.get('/presets', plannerController.getPresets);
plannerRoutes.post('/generate', plannerController.generate);
plannerRoutes.post('/chat', plannerController.chat);
plannerRoutes.post('/optimize/:tripId', plannerController.optimize);
plannerRoutes.post('/ai-recommend', plannerController.aiRecommend);
plannerRoutes.post('/compare-weights', plannerController.compareWeights);
