import { Request, Response, NextFunction } from 'express';
import { randomBytes } from 'crypto';
import { prisma } from '../db/prismaClient';
import { AuthUser, verifyGuestTripToken, signGuestTripToken } from '../middleware/auth';

/**
 * Xác định chủ sở hữu khi tạo chuyến đi:
 * - Có token hợp lệ -> gắn vào user đó.
 * - Khách vãng lai -> gắn vào guest user và cấp guestToken.
 */
async function resolveTripOwner(req: Request): Promise<{ userId: string; isGuest: boolean }> {
  const authed = req.user as AuthUser | undefined;
  if (authed) return { userId: authed.id, isGuest: false };

  let guest = await prisma.user.findFirst({ where: { email: "guest@travel.ai" } });
  if (!guest) {
    guest = await prisma.user.upsert({
      where: { email: "guest@travel.ai" },
      update: {},
      create: { email: "guest@travel.ai", name: "Guest" },
    });
  }
  return { userId: guest.id, isGuest: true };
}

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
    select: { id: true, userId: true, isPublic: true, user: { select: { email: true } } },
  });
  if (!trip) {
    res.status(404).json({ error: 'Trip not found' });
    return null;
  }
  const user = req.user as AuthUser | undefined;
  const isGuestOwner = trip.user?.email === 'guest@travel.ai' && verifyGuestTripToken(req, trip.id);

  if (!user) {
    // Chỉ cho phép guest chỉnh sửa chuyến đi của chính mình nếu có guestToken hợp lệ
    if (isGuestOwner) {
      return { trip };
    }
    res.status(401).json({ error: 'Vui lòng đăng nhập hoặc cung cấp guest token hợp lệ để chỉnh sửa chuyến đi này' });
    return null;
  }
  // Nếu chuyến đi trước đó thuộc tài khoản guest, tự động chuyển quyền sở hữu sang user vừa đăng nhập (nếu là chủ sở hữu guestToken)
  if (trip.user?.email === 'guest@travel.ai') {
    if (!isGuestOwner && trip.isPublic === false && user.role !== 'ADMIN') {
      res.status(403).json({ error: 'Không có quyền chỉnh sửa chuyến đi của khách khác' });
      return null;
    }
    await prisma.itinerary.update({
      where: { id: trip.id },
      data: { userId: user.id },
    });
    return { trip: { id: trip.id, userId: user.id } };
  }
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
    // Chưa đăng nhập: chỉ thấy các chuyến ĐÃ công khai (riêng tư không lộ qua list)
    if (!userId) filter.isPublic = true;

    const trips = await prisma.itinerary.findMany({
      where: filter,
      skip: (page - 1) * limit,
      take: limit,
      orderBy: { createdAt: "desc" },
      include: {
        itineraryDays: {
          orderBy: { dayIndex: "asc" },
          include: {
            items: { orderBy: { order: "asc" }, include: { place: true } },
          },
        },
      },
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
        user: { select: { email: true } },
        itineraryDays: {
          orderBy: { dayIndex: "asc" },
          include: {
            items: { orderBy: { order: "asc" }, include: { place: true } },
          },
        },
      },
    });

    if (!trip) {
      return res.status(404).json({ error: 'Trip not found' });
    }

    // Riêng tư: chỉ owner/admin hoặc khách vãng lai sở hữu chuyến đi đó (có guestToken)
    const user = req.user as AuthUser | undefined;
    const isOwner = user && (user.role === 'ADMIN' || trip.userId === user.id);
    const isGuestOwner = trip.user?.email === 'guest@travel.ai' && verifyGuestTripToken(req, trip.id);

    if (!isOwner && !trip.isPublic && !isGuestOwner) {
      if (!user) {
        return res.status(404).json({ error: 'Trip not found' });
      }
      return res.status(403).json({ error: 'Không có quyền xem chuyến đi này' });
    }

    res.json({ data: trip });
  } catch (error) {
    next(error);
  }
};

export const createTrip = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { userId, isGuest } = await resolveTripOwner(req);
    let { title, city, days, people, totalBudgetVnd, budgetCapVnd, startDate, endDate, numberOfDays } = req.body;
    
    if (!days && startDate && endDate) {
      const start = new Date(startDate);
      const end = new Date(endDate);
      days = Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;
    }
    const numDays = Math.max(1, Math.min(parseInt(days || numberOfDays) || 1, 30));
    const numPeople = Math.max(1, parseInt(people) || 1);
    const chosenCity = (city || 'Đà Nẵng').trim();

    const trip = await prisma.itinerary.create({
      data: {
        title: title?.trim() || `Chuyến đi ${chosenCity} (${numDays} ngày)`,
        city: chosenCity,
        days: numDays,
        people: numPeople,
        totalBudgetVnd: totalBudgetVnd ? parseInt(totalBudgetVnd) : null,
        budgetCapVnd: budgetCapVnd ? parseInt(budgetCapVnd) : null,
        userId: userId,
        itineraryDays: {
          create: Array.from({ length: numDays }, (_, i) => ({
            dayIndex: i + 1,
            estimatedCostVnd: 0,
          })),
        },
      },
      include: {
        itineraryDays: {
          orderBy: { dayIndex: 'asc' },
          include: {
            items: { orderBy: { order: 'asc' }, include: { place: true } },
          },
        },
      },
    });

    const guestToken = isGuest ? signGuestTripToken(trip.id) : undefined;

    res.status(201).json({
      data: trip,
      guestToken,
    });
  } catch (error) {
    next(error);
  }
};

interface PlanItemInput {
  placeId?: string | null;
  title?: string | null;
  description?: string | null;
  category?: string | null;
  startTime?: string | null;
  estimatedCostVnd?: number | null;
  includedInPackage?: boolean;
  latitude?: number | null;
  longitude?: number | null;
}

interface PlanDayInput {
  dayIndex?: number;
  estimatedCostVnd?: number | null;
  items?: PlanItemInput[];
}

export const updateTrip = async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!(await assertCanModify(req, res))) return;
    const { title, city, days, people, totalBudgetVnd, budgetCapVnd, plan } = req.body;

    // 1) Hạn mức ngân sách / thông tin header
    await prisma.itinerary.update({
      where: { id: req.params.id },
      data: {
        ...(title !== undefined ? { title } : {}),
        ...(city !== undefined ? { city } : {}),
        ...(days !== undefined && days !== null ? { days: parseInt(days) } : {}),
        ...(people !== undefined && people !== null ? { people: parseInt(people) } : {}),
        ...(totalBudgetVnd !== undefined && totalBudgetVnd !== null
          ? { totalBudgetVnd: parseInt(totalBudgetVnd) }
          : {}),
        ...(budgetCapVnd !== undefined
          ? { budgetCapVnd: budgetCapVnd === null ? null : parseInt(budgetCapVnd) }
          : {}),
      },
    });

    // 2) Đồng bộ plan (days + items) từ UI — thay toàn bộ trong 1 transaction.
    // Đậy placeId không tồn tại thành null (item thêm tay) để không vi phạm FK.
    if (Array.isArray(plan)) {
      const planDays: PlanDayInput[] = plan.slice(0, 30);
      const requestedPlaceIds = [
        ...new Set(
          planDays.flatMap((d) => (d.items ?? [])).map((i) => i.placeId).filter(Boolean)
        ),
      ] as string[];
      const existing = requestedPlaceIds.length
        ? new Set(
            (await prisma.place.findMany({
              where: { id: { in: requestedPlaceIds } },
              select: { id: true },
            })).map((p) => p.id)
          )
        : new Set<string>();

      // Tự động tìm placeId theo tên địa điểm nếu item bị thiếu placeId
      const tripExisting = await prisma.itinerary.findUnique({
        where: { id: req.params.id },
        select: { city: true },
      });
      const cityPlaces = tripExisting?.city
        ? await prisma.place.findMany({
            where: { city: tripExisting.city },
            select: { id: true, name: true },
          })
        : [];
      const cityPlaceMap = new Map<string, string>();
      cityPlaces.forEach((p) => {
        cityPlaceMap.set(p.name.trim().toLowerCase(), p.id);
      });

      await prisma.$transaction(async (tx) => {
        await tx.itineraryDay.deleteMany({ where: { itineraryId: req.params.id } });
        for (const [idx, d] of planDays.entries()) {
          const dayIndex = typeof d.dayIndex === "number" ? d.dayIndex : idx + 1;
          const items = (d.items ?? []).slice(0, 100);
          const computedCost = items.reduce(
            (s, it) => s + (it.includedInPackage ? 0 : it.estimatedCostVnd || 0),
            0
          );
          await tx.itineraryDay.create({
            data: {
              itineraryId: req.params.id,
              dayIndex,
              estimatedCostVnd:
                d.estimatedCostVnd != null ? d.estimatedCostVnd : computedCost,
              items: {
                create: items.map((it, order) => {
                  let finalPlaceId =
                    it.placeId && existing.has(it.placeId) ? it.placeId : null;
                  if (!finalPlaceId && it.title) {
                    finalPlaceId = cityPlaceMap.get(it.title.trim().toLowerCase()) || null;
                  }
                  return {
                    placeId: finalPlaceId,
                    title: it.title ?? null,
                    description: it.description ?? null,
                    category: it.category ?? null,
                    startTime: it.startTime ?? null,
                    estimatedCostVnd: it.estimatedCostVnd ?? null,
                    latitude: typeof it.latitude === "number" && Number.isFinite(it.latitude) ? it.latitude : null,
                    longitude: typeof it.longitude === "number" && Number.isFinite(it.longitude) ? it.longitude : null,
                    includedInPackage: Boolean(it.includedInPackage),
                    order,
                  };
                }),
              },
            },
          });
        }
      });
    }

    const trip = await prisma.itinerary.findUnique({
      where: { id: req.params.id },
      include: {
        itineraryDays: {
          orderBy: { dayIndex: "asc" },
          include: { items: { orderBy: { order: "asc" }, include: { place: true } } },
        },
      },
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

// ============================================================
// Chia sẻ công khai/riêng tư — PATCH /api/trips/:id/share
// ============================================================
export const setShare = async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!(await assertCanModify(req, res))) return;
    const isPublic = Boolean(req.body?.isPublic);

    const existing = await prisma.itinerary.findUnique({
      where: { id: req.params.id },
      select: { shareSlug: true },
    });

    // Khi bật chia sẻ mới sinh slug (duy nhất, không đổi khi tắt để link không chết)
    let shareSlug = existing?.shareSlug ?? null;
    if (isPublic && !shareSlug) {
      for (let attempt = 0; attempt < 5 && !shareSlug; attempt++) {
        const candidate = randomBytes(5).toString('hex'); // 10 ký tự hex URL-safe
        const clash = await prisma.itinerary.findUnique({ where: { shareSlug: candidate } });
        if (!clash) shareSlug = candidate;
      }
      if (!shareSlug) {
        return res.status(500).json({ error: 'Không sinh được slug chia sẻ — thử lại.' });
      }
    }

    const trip = await prisma.itinerary.update({
      where: { id: req.params.id },
      data: { isPublic, ...(shareSlug ? { shareSlug } : {}) },
      select: { id: true, isPublic: true, shareSlug: true },
    });

    res.json({
      data: {
        ...trip,
        shareUrl: trip.isPublic && trip.shareSlug ? `/shared/${trip.shareSlug}` : null,
      },
    });
  } catch (error) {
    next(error);
  }
};

// ============================================================
// Link công khai — GET /api/trips/shared/:slug (không cần đăng nhập)
// Chỉ lộ trip isPublic=true; sai slug / riêng tư → 404 (không phân biệt 403)
// ============================================================
export const getSharedTrip = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const slug = (req.params.slug || '').trim();
    const trip = await prisma.itinerary.findUnique({
      where: { shareSlug: slug },
      include: {
        user: { select: { name: true, email: true } },
        itineraryDays: {
          orderBy: { dayIndex: 'asc' },
          include: {
            items: { orderBy: { order: 'asc' }, include: { place: true } },
          },
        },
      },
    });
    if (!slug || !trip || !trip.isPublic) {
      return res.status(404).json({ error: 'Không tìm thấy lịch trình công khai.' });
    }
    res.json({ data: trip });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/trips/:id/claim — Chuyển quyền sở hữu chuyến đi guest sang tài khoản vừa đăng nhập/đăng ký.
 */
export const claimTrip = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const auth = await assertCanModify(req, res);
    if (!auth) return;
    res.json({ data: { id: auth.trip.id, userId: auth.trip.userId } });
  } catch (error) {
    next(error);
  }
};
