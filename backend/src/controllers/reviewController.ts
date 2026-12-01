import { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { prisma } from "../db/prismaClient";
import { Prisma, ModerationStatus } from "@prisma/client";

const reviewCreateSchema = z.object({
  rating: z.number().int().min(1, "Đánh giá tối thiểu 1 sao").max(5, "Đánh giá tối đa 5 sao"),
  comment: z.string().trim().max(1000, "Nhận xét tối đa 1000 ký tự").optional(),
});

/** Response DTO — khớp `PlaceReview` trong frontend/lib/types.ts */
function toReviewDto(r: {
  id: string;
  placeId: string;
  userId?: string;
  rating: number;
  comment: string | null;
  status: ModerationStatus;
  helpful: number;
  createdAt: Date;
  user: { name: string | null; email: string };
  helpfulVotes?: Array<{ id: string }>; // include khi biết user
}) {
  return {
    id: r.id,
    placeId: r.placeId,
    userId: r.userId,
    userName: r.user.name ?? r.user.email.split("@")[0],
    rating: r.rating,
    comment: r.comment,
    status: r.status.toLowerCase() as "approved" | "pending" | "rejected",
    rejectionReason: (r as any).rejectionReason ?? null,
    helpful: r.helpful,
    /** user hiện tại đã vote "hữu ích" chưa (cần optionalAuth) */
    votedByMe: (r.helpfulVotes?.length ?? 0) > 0,
    createdAt: r.createdAt.toISOString(),
  };
}

const reviewInclude = { user: { select: { name: true, email: true } } } as const;

/** Include thêm danh sách vote của user hiện tại (nếu có token) */
function buildReviewInclude(userId?: string): Prisma.ReviewInclude {
  const include: Prisma.ReviewInclude = {
    user: { select: { name: true, email: true } },
  };
  if (userId) {
    include.helpfulVotes = { where: { userId }, select: { id: true } };
  }
  return include;
}

/** Tìm place theo id hoặc slug (frontend có thể gửi dạng slug) */
async function findPlace(idOrSlug: string) {
  return prisma.place.findFirst({
    where: { OR: [{ id: idOrSlug }, { slug: idOrSlug }] },
    select: { id: true },
  });
}

/** GET /api/places/:placeId/reviews — danh sách đánh giá ĐÃ DUYỆT của một địa điểm */
export const listPlaceReviews = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const place = await findPlace(req.params.placeId);
    if (!place) return res.status(404).json({ error: "Không tìm thấy địa điểm" });

    const reviews = await prisma.review.findMany({
      where: { placeId: place.id, status: "APPROVED" },
      include: buildReviewInclude(req.user?.id),
      orderBy: { createdAt: "desc" },
      take: 50,
    });

    let myReviews: ReturnType<typeof toReviewDto>[] = [];
    if (req.user?.id) {
      const userReviews = await prisma.review.findMany({
        where: {
          placeId: place.id,
          userId: req.user.id,
        },
        include: buildReviewInclude(req.user.id),
        orderBy: { createdAt: "desc" },
      });
      myReviews = userReviews.map(toReviewDto);
    }

    res.json({
      data: reviews.map(toReviewDto),
      myReviews,
      myReview: myReviews[0] ?? null,
    });
  } catch (error) {
    next(error);
  }
};

/** POST /api/places/:placeId/reviews — gửi đánh giá (cần đăng nhập, chờ duyệt) */
export const createReview = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = reviewCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ" });
    }

    const place = await findPlace(req.params.placeId);
    if (!place) return res.status(404).json({ error: "Không tìm thấy địa điểm" });

    // Kiểm tra trạng thái xác thực email của người dùng:
    // Nếu tài khoản đã xác thực email (hoặc là Admin) -> tự động duyệt (APPROVED) và hiển thị ngay
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: { isEmailVerified: true, role: true },
    });
    const isAutoApproved = Boolean(
      user?.isEmailVerified ||
      user?.role === "ADMIN" ||
      req.user?.isEmailVerified ||
      req.user?.role === "ADMIN"
    );
    const targetStatus = isAutoApproved ? "APPROVED" : "PENDING";

    const review = await prisma.review.create({
      data: {
        placeId: place.id,
        userId: req.user!.id,
        rating: parsed.data.rating,
        comment: parsed.data.comment || null,
        status: targetStatus,
      },
      include: buildReviewInclude(req.user!.id),
    });

    if (targetStatus === "APPROVED") {
      await syncPlaceRating(place.id);
    }

    res.status(201).json({
      data: toReviewDto(review),
      message: isAutoApproved
        ? "Đã gửi đánh giá thành công! Đánh giá của bạn đã được hiển thị công khai."
        : "Đã gửi đánh giá thành công! Đánh giá của bạn đang ở trạng thái chờ duyệt và sẽ hiển thị công khai sau khi được quản trị viên phê duyệt.",
    });
  } catch (error: any) {
    next(error);
  }
};

/** POST /api/reviews/:id/helpful — vote "hữu ích", mỗi user1 lần (cần đăng nhập) */
export const markHelpful = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const review = await prisma.review.findUnique({ where: { id: req.params.id } });
    if (!review) return res.status(404).json({ error: "Không tìm thấy đánh giá" });

    const existing = await prisma.reviewHelpful.findUnique({
      where: {
        reviewId_userId: { reviewId: review.id, userId: req.user!.id },
      },
    });
    if (existing) {
      return res.status(409).json({ error: "Bạn đã bình chọn đánh giá này rồi" });
    }

    await prisma.$transaction([
      prisma.reviewHelpful.create({
        data: { reviewId: review.id, userId: req.user!.id },
      }),
      prisma.review.update({
        where: { id: review.id },
        data: { helpful: { increment: 1 } },
      }),
    ]);

    const updated = await prisma.review.findUniqueOrThrow({
      where: { id: review.id },
      select: { id: true, helpful: true },
    });
    res.json({ data: { id: updated.id, helpful: updated.helpful, votedByMe: true } });
  } catch (error: any) {
    if (error?.code === "P2002") {
      return res.status(409).json({ error: "Bạn đã bình chọn đánh giá này rồi" });
    }
    next(error);
  }
};

/** GET /api/admin/reviews?status= — toàn bộ đánh giá kèm tên user/place (admin) */
export const adminListReviews = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const raw = String(req.query.status ?? "").toUpperCase();
    const status = ["PENDING", "APPROVED", "REJECTED"].includes(raw)
      ? (raw as ModerationStatus)
      : undefined;

    const reviews = await prisma.review.findMany({
      where: status ? { status } : {},
      include: {
        ...reviewInclude,
        place: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 200,
    });

    res.json({
      data: reviews.map((r) => ({
        ...toReviewDto(r),
        placeName: r.place.name,
      })),
    });
  } catch (error) {
    next(error);
  }
};

const statusSchema = z.object({
  status: z.enum(["PENDING", "APPROVED", "REJECTED"]),
  reason: z.string().trim().max(500).optional(),
});

/** Tính lại điểm rating trung bình cho địa điểm dựa trên các đánh giá ĐÃ DUYỆT (APPROVED) */
export async function syncPlaceRating(placeId: string): Promise<number | null> {
  try {
    const stats = await prisma.review.aggregate({
      where: { placeId, status: "APPROVED" },
      _avg: { rating: true },
      _count: { rating: true },
    });

    const avg = stats._avg.rating !== null ? Math.round(stats._avg.rating * 10) / 10 : null;
    await prisma.place.update({
      where: { id: placeId },
      data: { rating: avg },
    });
    return avg;
  } catch (err) {
    console.error("Lỗi đồng bộ rating địa điểm:", err);
    return null;
  }
}

/** PATCH /api/admin/reviews/:id/status — duyệt / từ chối đánh giá & bắn thông báo */
export const adminSetReviewStatus = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = statusSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Trạng thái không hợp lệ" });
    }

    const review = await prisma.review.findUnique({
      where: { id: req.params.id },
      include: { place: { select: { id: true, name: true } } },
    });
    if (!review) return res.status(404).json({ error: "Không tìm thấy đánh giá" });

    const newStatus = parsed.data.status;
    const rejectionReason =
      newStatus === "REJECTED"
        ? (parsed.data.reason || "Nội dung chưa phù hợp với tiêu chuẩn cộng đồng")
        : null;

    const updated = await prisma.review.update({
      where: { id: review.id },
      data: {
        status: newStatus,
        rejectionReason: rejectionReason,
      },
      include: {
        ...reviewInclude,
        place: { select: { id: true, name: true } },
      },
    });

    // Tự động tính toán lại rating của địa điểm từ các đánh giá đã duyệt
    await syncPlaceRating(review.placeId);

    // Gửi thông báo hệ thống cho tác giả đánh giá (nếu tác giả không phải admin thao tác)
    try {
      if (review.userId && req.user && review.userId !== req.user.id) {
        if (newStatus === "APPROVED") {
          await prisma.notification.create({
            data: {
              userId: review.userId,
              actorId: req.user.id,
              type: "REVIEW_APPROVED",
              content: `Đánh giá của bạn về "${review.place.name}" (${review.rating} sao) đã được phê duyệt và hiển thị công khai!`,
            },
          });
        } else if (newStatus === "REJECTED") {
          await prisma.notification.create({
            data: {
              userId: review.userId,
              actorId: req.user.id,
              type: "REVIEW_REJECTED",
              content: `Đánh giá về "${review.place.name}" không được phê duyệt. Lý do: ${rejectionReason}`,
            },
          });
        }
      }
    } catch (notifErr) {
      console.error("Lỗi tạo thông báo đánh giá:", notifErr);
    }

    res.json({
      data: {
        ...toReviewDto(updated),
        placeName: review.place.name,
      },
    });
  } catch (error) {
    next(error);
  }
};

/** DELETE /api/reviews/:id hoặc /api/admin/reviews/:id — tác giả hoặc ADMIN xóa đánh giá */
export const deleteReview = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const review = await prisma.review.findUnique({ where: { id: req.params.id } });
    if (!review) return res.status(404).json({ error: "Không tìm thấy đánh giá" });

    if (review.userId !== req.user!.id && req.user!.role !== "ADMIN") {
      return res.status(403).json({ error: "Bạn không có quyền xóa đánh giá này" });
    }

    await prisma.review.delete({ where: { id: review.id } });

    // Tính lại rating địa điểm nếu đánh giá vừa xóa từng được duyệt
    if (review.status === "APPROVED") {
      await syncPlaceRating(review.placeId);
    }

    res.json({ data: { deleted: true, id: review.id } });
  } catch (error) {
    next(error);
  }
};
