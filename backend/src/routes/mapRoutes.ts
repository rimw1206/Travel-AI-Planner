import { Router } from 'express';
import * as mapController from '../controllers/mapController';

export const mapRoutes = Router();

mapRoutes.post('/directions', mapController.getDirections);
mapRoutes.get('/geocode', mapController.geocode);
mapRoutes.get('/reverse-geocode', mapController.reverseGeocode);
mapRoutes.get('/autocomplete', mapController.autocomplete);
mapRoutes.post('/distance-matrix', mapController.distanceMatrix);
mapRoutes.post('/time-matrix', mapController.travelTimeMatrix);
mapRoutes.post('/travel-cost', mapController.travelCost);
