import { Request, Response, NextFunction } from 'express';
import { prisma } from '../db/prismaClient';
import { AuthUser } from '../middleware/auth';

/**
 * Kiểm tra quyền sửa/xóa chuyến đi: chỉ chủ sở hữu hoặc admin.
 * Trả về lỗi chuẩn (404/403) nếu không được phép.
 */
async function assertCanModify(
  req: Request,
  res: Response
): Promise<{ trip: { id: string; userId: string } } | null> {
  const trip = await prisma.itinerary.findUnique({
    where: { id: req.params.id },
    select: { id: true, userId: true },
  });
  if (!trip) {
    res.status(404).json({ error: 'Trip not found' });
    return null;
  }
  const user = req.user as AuthUser;
  if (user.role !== 'ADMIN' && trip.userId !== user.id) {
    res.status(403).json({ error: 'Không có quyền chỉnh sửa chuyến đi này' });
    return null;
  }
  return { trip };
}

export const listTrips = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 10;
    let userId = req.query.userId as string | undefined;

    // Đã đăng nhập: luôn chỉ thấy chuyến của mình (admin có thể lọc theo userId tùy ý)
    if (req.user && req.user.role !== 'ADMIN') userId = req.user.id;

    const filter: any = {};
    if (userId) filter.userId = userId;

    const trips = await prisma.itinerary.findMany({
      where: filter,
      skip: (page - 1) * limit,
      take: limit,
      include: {
        itineraryDays: {
          include: { items: { include: { place: true } } }
        }
      }
    });

    const total = await prisma.itinerary.count({ where: filter });

    res.json({
      data: trips,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getTrip = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const trip = await prisma.itinerary.findUnique({
      where: { id: req.params.id },
      include: {
        itineraryDays: {
          include: { items: { include: { place: true } } }
        }
      }
    });

    if (!trip) {
      return res.status(404).json({ error: 'Trip not found' });
    }

    res.json({ data: trip });
  } catch (error) {
    next(error);
  }
};

export const createTrip = async (req: Request, res: Response, next: NextFunction) => {
  try {
    // userId lấy từ token (requireAuth) — không tin body
    const user = req.user!;

    let { title, city, days, people, totalBudgetVnd, startDate, endDate, numberOfDays } = req.body;
    
    if (!days && startDate && endDate) {
      const start = new Date(startDate);
      const end = new Date(endDate);
      days = Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;
    }
    if (!days) days = numberOfDays || 1;

    const trip = await prisma.itinerary.create({
      data: {
        title: title || 'New Trip',
        city: city || 'Unknown City',
        days: parseInt(days),
        people: parseInt(people) || 1,
        totalBudgetVnd: parseInt(totalBudgetVnd) || null,
        userId: user.id
      },
    });

    res.status(201).json({ data: trip });
  } catch (error) {
    next(error);
  }
};

export const updateTrip = async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!(await assertCanModify(req, res))) return;
    const { title, city, days, people, totalBudgetVnd } = req.body;
    
    const trip = await prisma.itinerary.update({
      where: { id: req.params.id },
      data: {
        title,
        city,
        days: days ? parseInt(days) : undefined,
        people: people ? parseInt(people) : undefined,
        totalBudgetVnd: totalBudgetVnd ? parseInt(totalBudgetVnd) : undefined
      },
      include: {
        itineraryDays: { include: { items: true } }
      }
    });

    res.json({ data: trip });
  } catch (error) {
    next(error);
  }
};

export const updateTripWeights = async (req: Request, res: Response, next: NextFunction) => {
  if (!(await assertCanModify(req, res))) return;
  // Not supported well without preferences field in Itinerary, returning 200 dummy
  res.json({ data: { weights: req.body, trip: req.params.id } });
};

export const updateTripStatus = async (req: Request, res: Response, next: NextFunction) => {
  if (!(await assertCanModify(req, res))) return;
  // Not supported in schema, returning 200 dummy
  res.json({ data: { id: req.params.id, status: req.body.status } });
};

export const deleteTrip = async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!(await assertCanModify(req, res))) return;
    await prisma.itinerary.delete({
      where: { id: req.params.id },
    });
    res.json({ message: 'Trip deleted successfully' });
  } catch (error) {
    next(error);
  }
};
