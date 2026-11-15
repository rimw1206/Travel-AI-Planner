import { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { prisma } from "../db/prismaClient";

const updateProfileSchema = z.object({
  name: z.string().trim().min(1, "Tên không được để trống").max(60, "Tên tối đa 60 ký tự"),
});

const updatePreferencesSchema = z.object({
  weights: z
    .object({
      cost: z.number().min(0).max(1),
      food: z.number().min(0).max(1),
      shopping: z.number().min(0).max(1),
      entertainment: z.number().min(0).max(1),
    })
    .optional(),
  pace: z.enum(["slow", "moderate", "fast"]).optional(),
  defaultInterests: z.array(z.string()).max(10).optional(),
});

/** GET /api/user/profile — Lấy hồ sơ người dùng + số liệu thống kê */
export const getProfile = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.id;
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        isEmailVerified: true,
        preferences: true,
        createdAt: true,
        _count: {
          select: {
            itineraries: true,
            posts: true,
            reviews: true,
          },
        },
      },
    });

    if (!user) {
      return res.status(404).json({ error: "Không tìm thấy người dùng" });
    }

    res.json({
      data: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        isEmailVerified: user.isEmailVerified,
        preferences: user.preferences ?? {
          weights: { cost: 0.25, food: 0.25, shopping: 0.25, entertainment: 0.25 },
          pace: "moderate",
          defaultInterests: [],
        },
        createdAt: user.createdAt.toISOString(),
        stats: {
          tripsCount: user._count.itineraries,
          postsCount: user._count.posts,
          reviewsCount: user._count.reviews,
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

/** PUT /api/user/profile — Cập nhật thông tin cơ bản (họ tên) */
export const updateProfile = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = updateProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ" });
    }

    const updated = await prisma.user.update({
      where: { id: req.user!.id },
      data: {
        name: parsed.data.name,
      },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        isEmailVerified: true,
        preferences: true,
      },
    });

    res.json({
      message: "Cập nhật hồ sơ thành công",
      data: updated,
    });
  } catch (error) {
    next(error);
  }
};

/** PUT /api/user/preferences — Cập nhật cấu hình sở thích và trọng số AI cá nhân */
export const updatePreferences = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = updatePreferencesSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ" });
    }

    const { weights, pace, defaultInterests } = parsed.data;

    // Chuẩn hóa tổng trọng số về 1 nếu có cung cấp
    let normalizedWeights = weights;
    if (weights) {
      const sum = weights.cost + weights.food + weights.shopping + weights.entertainment;
      if (sum > 0) {
        normalizedWeights = {
          cost: Math.round((weights.cost / sum) * 100) / 100,
          food: Math.round((weights.food / sum) * 100) / 100,
          shopping: Math.round((weights.shopping / sum) * 100) / 100,
          entertainment: Math.round((weights.entertainment / sum) * 100) / 100,
        };
      }
    }

    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: { preferences: true },
    });

    const currentPrefs = (user?.preferences as any) || {};
    const newPreferences = {
      ...currentPrefs,
      ...(normalizedWeights ? { weights: normalizedWeights } : {}),
      ...(pace ? { pace } : {}),
      ...(defaultInterests ? { defaultInterests } : {}),
    };

    const updated = await prisma.user.update({
      where: { id: req.user!.id },
      data: {
        preferences: newPreferences,
      },
      select: {
        id: true,
        email: true,
        preferences: true,
      },
    });

    res.json({
      message: "Đã lưu cài đặt trọng số AI và sở thích cá nhân thành công!",
      data: updated.preferences,
    });
  } catch (error) {
    next(error);
  }
};
