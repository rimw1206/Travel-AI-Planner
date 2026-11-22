import { Request, Response, NextFunction } from "express";
import { prisma } from "../db/prismaClient";

/**
 * GET /api/notifications
 * Lấy danh sách thông báo của người dùng hiện tại + số lượng chưa đọc.
 */
export const listNotifications = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.id;

    const [notifications, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where: { userId },
        include: {
          actor: { select: { id: true, name: true, email: true } },
          post: { select: { id: true, title: true } },
          comment: { select: { id: true, content: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 40,
      }),
      prisma.notification.count({
        where: { userId, isRead: false },
      }),
    ]);

    const formatted = notifications.map((n) => ({
      id: n.id,
      userId: n.userId,
      actorId: n.actorId,
      actor: {
        id: n.actor.id,
        name: n.actor.name,
        email: n.actor.email,
        displayName: n.actor.name ?? n.actor.email.split("@")[0],
      },
      type: n.type,
      postId: n.postId,
      post: n.post ? { id: n.post.id, title: n.post.title } : null,
      commentId: n.commentId,
      content: n.content ?? (n.comment ? n.comment.content : null),
      isRead: n.isRead,
      createdAt: n.createdAt.toISOString(),
    }));

    res.json({
      data: formatted,
      unreadCount,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/notifications/:id/read
 * Đánh dấu một thông báo là đã đọc.
 */
export const markAsRead = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const userId = req.user!.id;

    const notification = await prisma.notification.findFirst({
      where: { id, userId },
    });

    if (!notification) {
      return res.status(404).json({ error: "Không tìm thấy thông báo" });
    }

    await prisma.notification.update({
      where: { id },
      data: { isRead: true },
    });

    res.json({ message: "Đã đánh dấu thông báo là đã đọc" });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/notifications/read-all
 * Đánh dấu tất cả thông báo của người dùng là đã đọc.
 */
export const markAllAsRead = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.id;

    await prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true },
    });

    res.json({ message: "Đã đánh dấu tất cả thông báo là đã đọc" });
  } catch (error) {
    next(error);
  }
};
