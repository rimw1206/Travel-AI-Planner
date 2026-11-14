import { Router } from 'express';
import * as placeController from '../controllers/placeController';
import { requireAdmin } from '../middleware/auth';

export const placeRoutes = Router();

// Đọc: công khai
placeRoutes.get('/', placeController.listPlaces);
placeRoutes.get('/nearby', placeController.findNearbyPlaces);
placeRoutes.get('/cities', placeController.getAvailableCities);
placeRoutes.get('/:idOrSlug', placeController.getPlace);

// Ghi: tạo, cập nhật, xóa CHỈ DÀNH CHO ADMIN
placeRoutes.post('/', requireAdmin, placeController.createPlace);
placeRoutes.put('/:id', requireAdmin, placeController.updatePlace);
placeRoutes.delete('/:id', requireAdmin, placeController.deletePlace);
