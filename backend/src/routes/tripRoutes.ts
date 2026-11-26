import { Router } from 'express';
import * as tripController from '../controllers/tripController';
import { requireAuth, optionalAuth } from '../middleware/auth';

export const tripRoutes = Router();

// GET: đọc công khai — nếu có token thì chỉ thấy chuyến của chính mình
tripRoutes.get('/', optionalAuth, tripController.listTrips);
// Link chia sẻ /shared/:slug — chỉ trip isPublic, không cần token (ĐẶT TRƯỚC /:id)
tripRoutes.get('/shared/:slug', tripController.getSharedTrip);
tripRoutes.get('/:id', optionalAuth, tripController.getTrip);

// Ghi: nếu có token thì gắn vào user, guest được phép tạo và cập nhật chuyến đi của guest
tripRoutes.post('/', optionalAuth, tripController.createTrip);
tripRoutes.post('/:id/claim', requireAuth, tripController.claimTrip);
tripRoutes.put('/:id', optionalAuth, tripController.updateTrip);
tripRoutes.patch('/:id/share', requireAuth, tripController.setShare);
tripRoutes.patch('/:id/weights', requireAuth, tripController.updateTripWeights);
tripRoutes.patch('/:id/status', requireAuth, tripController.updateTripStatus);
tripRoutes.delete('/:id', requireAuth, tripController.deleteTrip);
