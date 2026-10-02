import { Router } from 'express';
import * as placeController from '../controllers/placeController';

export const placeRoutes = Router();

placeRoutes.get('/', placeController.listPlaces);
placeRoutes.get('/nearby', placeController.findNearbyPlaces);
placeRoutes.get('/:idOrSlug', placeController.getPlace);
placeRoutes.post('/', placeController.createPlace);
placeRoutes.put('/:id', placeController.updatePlace);
placeRoutes.delete('/:id', placeController.deletePlace);
