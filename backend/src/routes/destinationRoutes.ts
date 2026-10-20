import { Router } from 'express';
import * as placeController from '../controllers/placeController';
import { requireAdmin, requireAuth } from '../middleware/auth';

export const placeRoutes = Router();

// Đọc: công khai
placeRoutes.get('/', placeController.listPlaces);
placeRoutes.get('/nearby', placeController.findNearbyPlaces);
placeRoutes.get('/:idOrSlug', placeController.getPlace);

// Ghi: tạo/xóa cần quyền admin, cập nhật thông tin và hình ảnh cho phép người dùng đã đăng nhập
placeRoutes.post('/', requireAdmin, placeController.createPlace);
placeRoutes.put('/:id', requireAuth, placeController.updatePlace);
placeRoutes.delete('/:id', requireAdmin, placeController.deletePlace);
