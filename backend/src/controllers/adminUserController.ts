import { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { prisma } from "../db/prismaClient";

/** DTO cho bảng quản lý người dùng (admin) */
function toUserDto(u: {
  id: string;
  email: string;
  name: string | null;
  role: "USER" | "ADMIN";
  disabled: boolean;
  createdAt: Date;
  _count?: { itineraries: number; reviews: number; posts: number };
}) {
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    role: u.role,
    disabled: u.disabled,
    createdAt: u.createdAt.toISOString(),
    trips: u._count?.itineraries ?? 0,
    reviews: u._count?.reviews ?? 0,
    posts: u._count?.posts ?? 0,
  };
}

/** GET /api/admin/users — danh sách người dùng + thống kê (requireAdmin) */
export const listUsers = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const users = await prisma.user.findMany({
      include: {
        _count: { select: { itineraries: true, reviews: true, posts: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 200,
    });

    res.json({ data: users.map(toUserDto) });
  } catch (error) {
    next(error);
  }
};

const updateSchema = z
  .object({
    role: z.enum(["USER", "ADMIN"]).optional(),
    disabled: z.boolean().optional(),
  })
  .refine((v) => v.role !== undefined || v.disabled !== undefined, {
    message: "Không có gì để cập nhật",
  });

/** PATCH /api/admin/users/:id — đổi vai trò / khóa-mở khóa (requireAdmin) */
export const updateUser = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = updateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ" });
    }

    // Không tự thay đổi chính mình: tránh admin tự hạ quyền / tự khóa
    if (req.user!.id === req.params.id) {
      if (parsed.data.role !== undefined && parsed.data.role !== "ADMIN") {
        return res.status(400).json({ error: "Bạn không thể tự hạ quyền quản trị của chính mình" });
      }
      if (parsed.data.disabled === true) {
        return res.status(400).json({ error: "Bạn không thể tự khóa tài khoản của chính mình" });
      }
    }

    const existing = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!existing) return res.status(404).json({ error: "Không tìm thấy người dùng" });

    const user = await prisma.user.update({
      where: { id: existing.id },
      data: {
        role: parsed.data.role,
        disabled: parsed.data.disabled,
      },
      include: {
        _count: { select: { itineraries: true, reviews: true, posts: true } },
      },
    });

    res.json({ data: toUserDto(user) });
  } catch (error) {
    next(error);
  }
};
