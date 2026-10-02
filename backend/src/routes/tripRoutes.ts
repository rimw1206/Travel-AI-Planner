import { Router } from 'express';
import * as tripController from '../controllers/tripController';

export const tripRoutes = Router();

tripRoutes.get('/', tripController.listTrips);
tripRoutes.get('/:id', tripController.getTrip);
tripRoutes.post('/', tripController.createTrip);
tripRoutes.put('/:id', tripController.updateTrip);
tripRoutes.patch('/:id/weights', tripController.updateTripWeights);
tripRoutes.patch('/:id/status', tripController.updateTripStatus);
tripRoutes.delete('/:id', tripController.deleteTrip);
