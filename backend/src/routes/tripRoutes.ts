import { Router } from 'express';
import * as tripController from '../controllers/tripController';
import { requireAuth, optionalAuth } from '../middleware/auth';

export const tripRoutes = Router();

// GET: đọc công khai — nếu có token thì chỉ thấy chuyến của chính mình
tripRoutes.get('/', optionalAuth, tripController.listTrips);
// Link chia sẻ /shared/:slug — chỉ trip isPublic, không cần token (ĐẶT TRƯỚC /:id)
tripRoutes.get('/shared/:slug', tripController.getSharedTrip);
tripRoutes.get('/:id', optionalAuth, tripController.getTrip);

// Ghi: bắt buộc đăng nhập — userId lấy từ token, chủ sở hữu hoặc admin mới sửa/xóa được
tripRoutes.post('/', requireAuth, tripController.createTrip);
tripRoutes.put('/:id', requireAuth, tripController.updateTrip);
tripRoutes.patch('/:id/share', requireAuth, tripController.setShare);
tripRoutes.patch('/:id/weights', requireAuth, tripController.updateTripWeights);
tripRoutes.patch('/:id/status', requireAuth, tripController.updateTripStatus);
tripRoutes.delete('/:id', requireAuth, tripController.deleteTrip);
