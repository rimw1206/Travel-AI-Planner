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
});

/** Response DTO — khớp `CommunityPost` trong frontend/lib/types.ts */
function toPostDto(p: {
  id: string;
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

/** POST /api/posts/:id/like — thích bài viết, mỗi user 1 lần (PostLike unique) */
export const likePost = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const post = await prisma.post.findUnique({ where: { id: req.params.id } });
    if (!post) return res.status(404).json({ error: "Không tìm thấy bài viết" });

    const existing = await prisma.postLike.findUnique({
      where: { postId_userId: { postId: post.id, userId: req.user!.id } },
    });
    if (existing) {
      return res.status(409).json({ error: "Bạn đã thích bài viết này rồi" });
    }

    // Tạo bản ghi duy nhất + tăng bộ đếm (transaction để không lệch)
    await prisma.$transaction([
      prisma.postLike.create({ data: { postId: post.id, userId: req.user!.id } }),
      prisma.post.update({ where: { id: post.id }, data: { likes: { increment: 1 } } }),
    ]);

    const updated = await prisma.post.findUniqueOrThrow({
      where: { id: post.id },
      select: { likes: true },
    });
    res.json({ data: { id: post.id, likes: updated.likes, likedByMe: true } });
  } catch (error: any) {
    // Race: 2 request cùng lúc chạm unique constraint
    if (error?.code === "P2002") {
      return res.status(409).json({ error: "Bạn đã thích bài viết này rồi" });
    }
    next(error);
  }
};

// ============================================================
// Bình luận bài viết — GET/POST /api/posts/:id/comments
// ============================================================

/** DTO bình luận — dùng cho list/create */
function toCommentDto(c: {
  id: string;
  content: string;
  createdAt: Date;
  user: { name: string | null; email: string };
}) {
  return {
    id: c.id,
    content: c.content,
    authorName: c.user.name ?? c.user.email.split("@")[0],
    createdAt: c.createdAt.toISOString(),
  };
}

const commentInclude = { user: { select: { name: true, email: true } } } as const;

/** GET /api/posts/:id/comments — danh sách bình luận của bài (công khai) */
export const listComments = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const post = await prisma.post.findUnique({ where: { id: req.params.id } });
    if (!post) return res.status(404).json({ error: "Không tìm thấy bài viết" });

    const comments = await prisma.comment.findMany({
      where: { postId: post.id },
      include: commentInclude,
      orderBy: { createdAt: "asc" },
      take: 100,
    });

    res.json({ data: comments.map(toCommentDto) });
  } catch (error) {
    next(error);
  }
};

/** POST /api/posts/:id/comments — bình luận (cần đăng nhập) */
export const createComment = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = commentSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ" });
    }

    const post = await prisma.post.findUnique({ where: { id: req.params.id } });
    if (!post) return res.status(404).json({ error: "Không tìm thấy bài viết" });

    const comment = await prisma.comment.create({
      data: { postId: post.id, userId: req.user!.id, content: parsed.data.content },
      include: commentInclude,
    });

    res.status(201).json({ data: toCommentDto(comment) });
  } catch (error) {
    next(error);
  }
};
