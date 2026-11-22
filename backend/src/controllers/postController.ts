import { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "../db/prismaClient";

const postCreateSchema = z.object({
  title: z.string().trim().min(3, "Tiêu đề tối thiểu 3 ký tự").max(140, "Tiêu đề tối đa 140 ký tự"),
  content: z.string().trim().min(10, "Nội dung tối thiểu 10 ký tự").max(5000, "Nội dung tối đa 5000 ký tự"),
  city: z.string().trim().max(80).optional(),
  days: z.number().int().min(1).max(30).optional(),
  budgetVnd: z.number().int().min(0).max(1_000_000_000).optional(),
  tags: z.array(z.string().trim().min(1).max(30)).max(8).optional(),
  images: z.array(z.string().trim()).max(10).optional(),
});

const commentSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, "Bình luận không được để trống")
    .max(500, "Bình luận tối đa 500 ký tự"),
  parentId: z.string().trim().nullable().optional(),
});

/** Response DTO — khớp `CommunityPost` trong frontend/lib/types.ts */
function toPostDto(p: {
  id: string;
  userId: string;
  title: string;
  content: string;
  city: string;
  days: number;
  budgetVnd: number;
  likes: number;
  tags: string[];
  images?: string[];
  featured: boolean;
  createdAt: Date;
  user: { name: string | null; email: string };
  _count: { comments: number };
  likedBy?: Array<{ id: string }>;
}) {
  return {
    id: p.id,
    userId: p.userId,
    title: p.title,
    content: p.content,
    /** UI cũ hiển thị excerpt — lấy từ content, giữ cả 2 field để khỏi đổi shape */
    excerpt: p.content.length > 220 ? `${p.content.slice(0, 220)}…` : p.content,
    authorName: p.user.name ?? p.user.email.split("@")[0],
    city: p.city,
    days: p.days,
    budgetVnd: p.budgetVnd,
    likes: p.likes,
    /** Đếm thật từ bảng Comment (không còn cột bộ đếm giả) */
    comments: p._count.comments,
    /** Bài này đã được user hiện tại thích chưa (cần optionalAuth) */
    likedByMe: (p.likedBy?.length ?? 0) > 0,
    tags: p.tags,
    images: p.images ?? [],
    featured: p.featured,
    createdAt: p.createdAt.toISOString(),
  };
}

/** Include cho query post — thêm likedBy khi biết user (optionalAuth) */
function buildInclude(userId?: string): Prisma.PostInclude {
  const include: Prisma.PostInclude = {
    user: { select: { name: true, email: true } },
    _count: { select: { comments: true } },
  };
  if (userId) {
    include.likedBy = { where: { userId }, select: { id: true } };
  }
  return include;
}

/** GET /api/posts?city= — bảng tin cộng đồng, mới nhất trước */
export const listPosts = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const city = req.query.city ? String(req.query.city) : undefined;
    const posts = await prisma.post.findMany({
      where: city ? { city } : {},
      include: buildInclude(req.user?.id),
      orderBy: { createdAt: "desc" },
      take: 50,
    });

    res.json({ data: posts.map(toPostDto) });
  } catch (error) {
    next(error);
  }
};

/** GET /api/posts/:id — chi tiết một bài viết */
export const getPost = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const post = await prisma.post.findUnique({
      where: { id: req.params.id },
      include: buildInclude(req.user?.id),
    });
    if (!post) return res.status(404).json({ error: "Không tìm thấy bài viết" });

    res.json({ data: toPostDto(post) });
  } catch (error) {
    next(error);
  }
};

/** POST /api/posts — đăng bài (cần đăng nhập) */
export const createPost = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = postCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ" });
    }

    const post = await prisma.post.create({
      data: {
        userId: req.user!.id,
        title: parsed.data.title,
        content: parsed.data.content,
        city: parsed.data.city ?? "",
        days: parsed.data.days ?? 1,
        budgetVnd: parsed.data.budgetVnd ?? 0,
        tags: parsed.data.tags ?? [],
        images: parsed.data.images ?? [],
      },
      include: buildInclude(req.user!.id),
    });

    res.status(201).json({ data: toPostDto(post) });
  } catch (error) {
    next(error);
  }
};

/** POST /api/posts/:id/like — thích / bỏ thích (toggle) bài viết */
export const likePost = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const post = await prisma.post.findUnique({ where: { id: req.params.id } });
    if (!post) return res.status(404).json({ error: "Không tìm thấy bài viết" });

    const existing = await prisma.postLike.findUnique({
      where: { postId_userId: { postId: post.id, userId: req.user!.id } },
    });

    if (existing) {
      // Đã thích -> Bỏ thích (Unlike)
      await prisma.$transaction([
        prisma.postLike.delete({ where: { id: existing.id } }),
        prisma.post.update({
          where: { id: post.id },
          data: { likes: { decrement: 1 } },
        }),
      ]);

      const updated = await prisma.post.findUniqueOrThrow({
        where: { id: post.id },
        select: { likes: true },
      });
      return res.json({
        data: {
          id: post.id,
          likes: Math.max(0, updated.likes),
          likedByMe: false,
        },
      });
    }

    // Chưa thích -> Thích (Like)
    await prisma.$transaction([
      prisma.postLike.create({ data: { postId: post.id, userId: req.user!.id } }),
      prisma.post.update({ where: { id: post.id }, data: { likes: { increment: 1 } } }),
    ]);

    // Tạo thông báo POST_LIKE nếu người thích không phải tác giả bài viết
    if (post.userId !== req.user!.id) {
      await prisma.notification
        .create({
          data: {
            userId: post.userId,
            actorId: req.user!.id,
            type: "POST_LIKE",
            postId: post.id,
          },
        })
        .catch((err) => console.error("Lỗi tạo thông báo POST_LIKE:", err));
    }

    const updated = await prisma.post.findUniqueOrThrow({
      where: { id: post.id },
      select: { likes: true },
    });
    return res.json({
      data: {
        id: post.id,
        likes: updated.likes,
        likedByMe: true,
      },
    });
  } catch (error: any) {
    next(error);
  }
};

// ============================================================
// Bình luận bài viết — GET/POST /api/posts/:id/comments
// ============================================================

/** DTO bình luận — dùng cho list/create */
function toCommentDto(
  c: {
    id: string;
    userId: string;
    parentId?: string | null;
    content: string;
    createdAt: Date;
    user: { name: string | null; email: string };
    _count?: { commentLikes?: number; replies?: number };
    commentLikes?: Array<{ id: string }>;
  },
  likedByMeOverride?: boolean,
) {
  return {
    id: c.id,
    userId: c.userId,
    parentId: c.parentId ?? null,
    content: c.content,
    authorName: c.user.name ?? c.user.email.split("@")[0],
    createdAt: c.createdAt.toISOString(),
    likes: c._count?.commentLikes ?? c.commentLikes?.length ?? 0,
    replyCount: c._count?.replies ?? 0,
    likedByMe: likedByMeOverride !== undefined ? likedByMeOverride : (c.commentLikes?.length ?? 0) > 0,
  };
}

function buildCommentInclude(userId?: string): Prisma.CommentInclude {
  const include: Prisma.CommentInclude = {
    user: { select: { name: true, email: true } },
    _count: { select: { commentLikes: true, replies: true } },
  };
  if (userId) {
    include.commentLikes = { where: { userId }, select: { id: true } };
  }
  return include;
}

/** GET /api/posts/:id/comments — danh sách bình luận của bài (hỗ trợ optionalAuth) */
export const listComments = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const post = await prisma.post.findUnique({ where: { id: req.params.id } });
    if (!post) return res.status(404).json({ error: "Không tìm thấy bài viết" });

    const comments = await prisma.comment.findMany({
      where: { postId: post.id },
      include: buildCommentInclude(req.user?.id),
      orderBy: { createdAt: "asc" },
      take: 150,
    });

    res.json({ data: comments.map((c) => toCommentDto(c)) });
  } catch (error) {
    next(error);
  }
};

/** POST /api/posts/:id/comments — bình luận hoặc trả lời bình luận (cần đăng nhập & xác thực email) */
export const createComment = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = commentSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ" });
    }

    const post = await prisma.post.findUnique({ where: { id: req.params.id } });
    if (!post) return res.status(404).json({ error: "Không tìm thấy bài viết" });

    let parentComment = null;
    if (parsed.data.parentId) {
      parentComment = await prisma.comment.findFirst({
        where: { id: parsed.data.parentId, postId: post.id },
        select: { id: true, userId: true },
      });
      if (!parentComment) {
        return res.status(400).json({ error: "Bình luận cha không tồn tại hoặc không thuộc bài viết này" });
      }
    }

    const comment = await prisma.comment.create({
      data: {
        postId: post.id,
        userId: req.user!.id,
        content: parsed.data.content,
        parentId: parentComment ? parentComment.id : null,
      },
      include: buildCommentInclude(req.user!.id),
    });

    // Tạo thông báo cho người nhận phù hợp
    if (parentComment) {
      // Trả lời bình luận -> Thông báo cho tác giả của bình luận gốc nếu không phải chính mình
      if (parentComment.userId !== req.user!.id) {
        await prisma.notification
          .create({
            data: {
              userId: parentComment.userId,
              actorId: req.user!.id,
              type: "COMMENT_REPLY",
              postId: post.id,
              commentId: comment.id,
              content: parsed.data.content.slice(0, 120),
            },
          })
          .catch((err) => console.error("Lỗi tạo thông báo COMMENT_REPLY:", err));
      }
    } else {
      // Bình luận bài viết -> Thông báo cho tác giả bài viết nếu không phải chính mình
      if (post.userId !== req.user!.id) {
        await prisma.notification
          .create({
            data: {
              userId: post.userId,
              actorId: req.user!.id,
              type: "POST_COMMENT",
              postId: post.id,
              commentId: comment.id,
              content: parsed.data.content.slice(0, 120),
            },
          })
          .catch((err) => console.error("Lỗi tạo thông báo POST_COMMENT:", err));
      }
    }

    res.status(201).json({ data: toCommentDto(comment, false) });
  } catch (error) {
    next(error);
  }
};

/** POST /api/posts/:postId/comments/:commentId/like (hoặc /api/comments/:id/like) — thích / bỏ thích bình luận (toggle) */
export const likeComment = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const commentId = req.params.commentId || req.params.id;
    const comment = await prisma.comment.findUnique({
      where: { id: commentId },
      include: { post: { select: { id: true } } },
    });
    if (!comment) return res.status(404).json({ error: "Không tìm thấy bình luận" });

    const userId = req.user!.id;
    const existing = await prisma.commentLike.findUnique({
      where: { commentId_userId: { commentId: comment.id, userId } },
    });

    let likedByMe = false;
    if (existing) {
      await prisma.commentLike.delete({
        where: { id: existing.id },
      });
      likedByMe = false;
    } else {
      await prisma.commentLike.create({
        data: { commentId: comment.id, userId },
      });
      likedByMe = true;

      // Gửi thông báo COMMENT_LIKE nếu người thích không phải tác giả bình luận
      if (comment.userId !== userId) {
        await prisma.notification
          .create({
            data: {
              userId: comment.userId,
              actorId: userId,
              type: "COMMENT_LIKE",
              postId: comment.postId,
              commentId: comment.id,
              content: comment.content.slice(0, 120),
            },
          })
          .catch((err) => console.error("Lỗi tạo thông báo COMMENT_LIKE:", err));
      }
    }

    const likesCount = await prisma.commentLike.count({
      where: { commentId: comment.id },
    });

    res.json({
      data: {
        id: comment.id,
        likes: likesCount,
        likedByMe,
      },
    });
  } catch (error) {
    next(error);
  }
};

/** DELETE /api/posts/:id — xóa bài viết (tác giả hoặc admin) */
export const deletePost = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const post = await prisma.post.findUnique({
      where: { id: req.params.id },
      select: { id: true, userId: true },
    });
    if (!post) return res.status(404).json({ error: "Không tìm thấy bài viết" });

    if (req.user!.role !== "ADMIN" && post.userId !== req.user!.id) {
      return res.status(403).json({ error: "Bạn không có quyền xóa bài viết này" });
    }

    await prisma.post.delete({ where: { id: post.id } });

    res.json({ message: "Đã xóa bài viết thành công" });
  } catch (error) {
    next(error);
  }
};

/** DELETE /api/posts/:postId/comments/:commentId (hoặc DELETE /api/comments/:id) — xóa bình luận */
export const deleteComment = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const commentId = req.params.commentId || req.params.id;
    const comment = await prisma.comment.findUnique({
      where: { id: commentId },
      include: { post: { select: { id: true, userId: true } } },
    });
    if (!comment) return res.status(404).json({ error: "Không tìm thấy bình luận" });

    // Quyền xóa: tác giả bình luận, tác giả bài viết, hoặc admin
    const isCommentAuthor = comment.userId === req.user!.id;
    const isPostAuthor = comment.post.userId === req.user!.id;
    const isAdmin = req.user!.role === "ADMIN";

    if (!isCommentAuthor && !isPostAuthor && !isAdmin) {
      return res.status(403).json({ error: "Bạn không có quyền xóa bình luận này" });
    }

    await prisma.comment.delete({ where: { id: comment.id } });

    res.json({ message: "Đã xóa bình luận thành công" });
  } catch (error) {
    next(error);
  }
};

/** POST /api/comments/:id/like — thích / bỏ thích (toggle) bình luận */
export const likeComment = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const comment = await prisma.comment.findUnique({ where: { id: req.params.id } });
    if (!comment) return res.status(404).json({ error: "Không tìm thấy bình luận" });

    const existing = await prisma.commentLike.findUnique({
      where: { commentId_userId: { commentId: comment.id, userId: req.user!.id } },
    });

    if (existing) {
      // Đã thích -> Bỏ thích
      await prisma.$transaction([
        prisma.commentLike.delete({ where: { id: existing.id } }),
        prisma.comment.update({
          where: { id: comment.id },
          data: { likes: { decrement: 1 } },
        }),
      ]);

      const updated = await prisma.comment.findUniqueOrThrow({
        where: { id: comment.id },
        select: { likes: true },
      });
      return res.json({
        data: {
          id: comment.id,
          likes: Math.max(0, updated.likes),
          likedByMe: false,
        },
      });
    }

    // Chưa thích -> Thích
    await prisma.$transaction([
      prisma.commentLike.create({
        data: { commentId: comment.id, userId: req.user!.id },
      }),
      prisma.comment.update({
        where: { id: comment.id },
        data: { likes: { increment: 1 } },
      }),
    ]);

    const updated = await prisma.comment.findUniqueOrThrow({
      where: { id: comment.id },
      select: { likes: true },
    });
    return res.json({
      data: {
        id: comment.id,
        likes: updated.likes,
        likedByMe: true,
      },
    });
  } catch (error) {
    next(error);
  }
};
