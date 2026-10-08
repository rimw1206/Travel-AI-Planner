import { Router } from 'express';
import * as tripController from '../controllers/tripController';
import { requireAuth, optionalAuth } from '../middleware/auth';

export const tripRoutes = Router();

// GET: đọc công khai — nếu có token thì chỉ thấy chuyến của chính mình
tripRoutes.get('/', optionalAuth, tripController.listTrips);
tripRoutes.get('/:id', tripController.getTrip);

// Ghi: bắt buộc đăng nhập — userId lấy từ token, chủ sở hữu hoặc admin mới sửa/xóa được
tripRoutes.post('/', requireAuth, tripController.createTrip);
tripRoutes.put('/:id', requireAuth, tripController.updateTrip);
tripRoutes.patch('/:id/weights', requireAuth, tripController.updateTripWeights);
tripRoutes.patch('/:id/status', requireAuth, tripController.updateTripStatus);
tripRoutes.delete('/:id', requireAuth, tripController.deleteTrip);
