import { Request, Response, NextFunction } from "express";
import { Prisma } from "@prisma/client";
import { prisma } from "../db/prismaClient";

/**
 * Controller Quản trị Bài viết Cộng đồng (Admin Posts Management)
 */

/**
 * GET /api/admin/posts
 * Lấy danh sách bài viết cộng đồng cho bảng quản trị (phân trang, tìm kiếm, lọc)
 */
export const listPosts = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const page = Math.max(parseInt(req.query.page as string) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit as string) || 20, 1), 100);
    const search = ((req.query.search as string) || "").trim();
    const city = ((req.query.city as string) || "").trim();
    const featuredParam = req.query.featured as string | undefined;

    const where: Prisma.PostWhereInput = {};

    if (city) {
      where.city = { equals: city, mode: "insensitive" };
    }

    if (featuredParam !== undefined && featuredParam !== "") {
      where.featured = featuredParam === "true";
    }

    if (search) {
      where.OR = [
        { title: { contains: search, mode: "insensitive" } },
        { content: { contains: search, mode: "insensitive" } },
        { user: { name: { contains: search, mode: "insensitive" } } },
        { user: { email: { contains: search, mode: "insensitive" } } },
      ];
    }

    const [posts, total] = await Promise.all([
      prisma.post.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          user: { select: { id: true, name: true, email: true } },
          _count: { select: { comments: true, likedBy: true } },
        },
      }),
      prisma.post.count({ where }),
    ]);

    const formatted = posts.map((p) => ({
      id: p.id,
      title: p.title,
      content: p.content,
      excerpt: p.content.length > 180 ? `${p.content.slice(0, 180)}…` : p.content,
      city: p.city,
      days: p.days,
      budgetVnd: p.budgetVnd,
      likes: p.likes,
      comments: p._count.comments,
      featured: p.featured,
      tags: p.tags,
      images: p.images ?? [],
      createdAt: p.createdAt.toISOString(),
      author: {
        id: p.user.id,
        name: p.user.name ?? p.user.email.split("@")[0],
        email: p.user.email,
      },
    }));

    res.json({
      data: formatted,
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

/**
 * PATCH /api/admin/posts/:id/feature
 * Bật/Tắt trạng thái nổi bật (featured) của bài viết
 */
export const toggleFeaturePost = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const post = await prisma.post.findUnique({
      where: { id: req.params.id },
      select: { id: true, featured: true, title: true },
    });

    if (!post) {
      return res.status(404).json({ error: "Không tìm thấy bài viết" });
    }

    const newFeatured = req.body.featured !== undefined ? Boolean(req.body.featured) : !post.featured;

    const updated = await prisma.post.update({
      where: { id: post.id },
      data: { featured: newFeatured },
      select: { id: true, featured: true },
    });

    res.json({
      data: updated,
      message: updated.featured ? "Đã ghim bài viết lên mục nổi bật" : "Đã hủy ghim bài viết",
    });
  } catch (error) {
    next(error);
  }
};

/**
 * DELETE /api/admin/posts/:id
 * Xóa bài viết khỏi hệ thống (admin quyền lực cao nhất)
 */
export const deletePost = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const post = await prisma.post.findUnique({
      where: { id: req.params.id },
      select: { id: true, title: true },
    });

    if (!post) {
      return res.status(404).json({ error: "Không tìm thấy bài viết" });
    }

    await prisma.post.delete({
      where: { id: post.id },
    });

    res.json({ message: `Đã xóa bài viết "${post.title}" thành công` });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/admin/posts/:id/comments
 * Xem toàn bộ bình luận của một bài viết cụ thể
 */
export const listPostComments = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const comments = await prisma.comment.findMany({
      where: { postId: req.params.id },
      orderBy: { createdAt: "desc" },
      include: {
        user: { select: { id: true, name: true, email: true } },
        _count: { select: { commentLikes: true, replies: true } },
      },
    });

    res.json({
      data: comments.map((c) => ({
        id: c.id,
        content: c.content,
        parentId: c.parentId,
        createdAt: c.createdAt.toISOString(),
        likes: c._count.commentLikes,
        repliesCount: c._count.replies,
        author: {
          id: c.user.id,
          name: c.user.name ?? c.user.email.split("@")[0],
          email: c.user.email,
        },
      })),
    });
  } catch (error) {
    next(error);
  }
};

/**
 * DELETE /api/admin/comments/:id
 * Xóa một bình luận vi phạm
 */
export const deleteComment = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const comment = await prisma.comment.findUnique({
      where: { id: req.params.id },
      select: {
        id: true,
        postId: true,
        parentId: true,
      },
    });

    if (!comment) {
      return res.status(404).json({ error: "Không tìm thấy bình luận" });
    }

    // Lấy các bình luận con sẽ bị cascade xóa cùng
    const replies = await prisma.comment.findMany({
      where: { parentId: comment.id },
      select: { id: true },
    });
    const deletedIds = [comment.id, ...replies.map((r) => r.id)];

    await prisma.comment.delete({
      where: { id: comment.id },
    });

    res.json({
      message:
        replies.length > 0
          ? `Đã xóa bình luận và ${replies.length} phản hồi liên quan`
          : "Đã xóa bình luận thành công",
      deletedIds,
      deletedCount: deletedIds.length,
      postId: comment.postId,
    });
  } catch (error) {
    next(error);
  }
};
