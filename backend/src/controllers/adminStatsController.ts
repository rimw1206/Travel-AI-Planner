import { Request, Response, NextFunction } from "express";
import { Prisma } from "@prisma/client";
import { prisma } from "../db/prismaClient";

/**
 * Số liệu tổng quan cho dashboard /admin.
 *
 * Gộp tất cả truy vấn vào một endpoint để trang quản trị không phải gọi
 * 5-6 request riêng. Toàn bộ đều là COUNT/GROUP BY rẻ, index sẵn có.
 */
export const getStats = async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const [users, places, trips, posts, comments, reviews, reviewsPending] =
      await Promise.all([
        prisma.user.count(),
        prisma.place.count(),
        prisma.itinerary.count(),
        prisma.post.count(),
        prisma.comment.count(),
        prisma.review.count(),
        prisma.review.count({ where: { status: "PENDING" } }),
      ]);

    const priceAgg = await prisma.place.aggregate({
      _avg: { avgPriceVnd: true },
    });
    const avgPriceVnd = Math.round(priceAgg._avg.avgPriceVnd ?? 0);

    const grouped = await prisma.place.groupBy({
      by: ["city"],
      _count: { _all: true },
    });
    const byCity = grouped
      .map((g) => ({ city: g.city, count: g._count._all }))
      .sort((a, b) => b.count - a.count);

    const recentPlaces = await prisma.place.findMany({
      orderBy: { createdAt: "desc" },
      take: 6,
    });

    const pending = await prisma.review.findMany({
      where: { status: "PENDING" },
      orderBy: { createdAt: "desc" },
      take: 5,
      include: { user: { select: { name: true, email: true } } },
    });
    const pendingReviews = pending.map((r) => ({
      id: r.id,
      userName: r.user?.name ?? r.user?.email.split("@")[0] ?? "Ẩn danh",
      rating: r.rating,
      comment: r.comment,
      createdAt: r.createdAt.toISOString(),
    }));

    res.json({
      data: {
        counts: { users, places, trips, posts, comments, reviews, reviewsPending },
        avgPriceVnd,
        byCity,
        recentPlaces,
        pendingReviews,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/admin/trips — toàn bộ lịch trình của mọi người dùng.
 *
 * `GET /api/trips` chỉ cho admin thấy tất cả khi không truyền `userId`,
 * nhưng nó include cả cây ngày/hoạt động nặng và không kèm tên người tạo.
 * Endpoint này trả về dòng phẳng đúng cho bảng quản trị.
 */
export const listTrips = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = Math.min(parseInt(req.query.limit as string) || 50, 100);
    const search = ((req.query.search as string) || "").trim();

    const where: Prisma.ItineraryWhereInput = search
      ? {
          OR: [
            { title: { contains: search, mode: "insensitive" } },
            { city: { contains: search, mode: "insensitive" } },
            { user: { name: { contains: search, mode: "insensitive" } } },
            { user: { email: { contains: search, mode: "insensitive" } } },
          ],
        }
      : {};

    const [trips, total] = await Promise.all([
      prisma.itinerary.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          user: { select: { name: true, email: true } },
          itineraryDays: { select: { _count: { select: { items: true } } } },
        },
      }),
      prisma.itinerary.count({ where }),
    ]);

    res.json({
      data: trips.map((t) => ({
        id: t.id,
        title: t.title,
        city: t.city,
        days: t.days,
        people: t.people,
        totalBudgetVnd: t.totalBudgetVnd,
        userName: t.user?.name ?? t.user?.email.split("@")[0] ?? "—",
        itemCount: t.itineraryDays.reduce((s, d) => s + d._count.items, 0),
        createdAt: t.createdAt.toISOString(),
      })),
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (error) {
    next(error);
  }
};
