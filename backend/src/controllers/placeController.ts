import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { prisma } from '../db/prismaClient';
import { Prisma, PlaceCategory, PriceSource } from '@prisma/client';

/**
 * Chuyển đổi tên tiếng Việt có dấu thành slug URL thân thiện
 */
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)+/g, '');
}

/**
 * Tạo slug duy nhất tự động trên máy chủ, tránh trùng lặp
 */
export async function generateUniqueSlug(name: string, currentPlaceId?: string): Promise<string> {
  const baseSlug = slugify(name) || 'dia-diem';
  let candidate = baseSlug;
  let counter = 1;

  while (true) {
    const existing = await prisma.place.findFirst({
      where: {
        slug: candidate,
        ...(currentPlaceId ? { id: { not: currentPlaceId } } : {}),
      },
      select: { id: true },
    });

    if (!existing) {
      return candidate;
    }

    counter++;
    candidate = `${baseSlug}-${counter}`;
  }
}

export interface NormalizedPlaceImage {
  url: string;
  caption: string | null;
}

export function normalizeImages(rawImages: any[] | null | undefined): NormalizedPlaceImage[] | null {
  if (rawImages === undefined) return null;
  if (!rawImages || !Array.isArray(rawImages)) return [];

  return rawImages
    .map((img) => {
      if (typeof img === 'string') {
        return {
          url: img.trim(),
          caption: null,
        };
      }
      return {
        url: String(img?.url || '').trim(),
        caption: img?.caption ? String(img.caption).trim() : null,
      };
    })
    .filter((img) => Boolean(img.url));
}

// ======================== Validation Schemas (Zod) ========================

const placeImageInputSchema = z.union([
  z.string().trim().min(1, 'URL ảnh không được để trống'),
  z.object({
    url: z.string().trim().min(1, 'URL ảnh không được để trống'),
    caption: z.string().trim().max(255).optional().nullable(),
  }),
]);

const openingHoursInputSchema = z.union([
  z.string().trim().max(255, 'Giờ mở cửa tối đa 255 ký tự'),
  z.record(z.any()),
]).optional().nullable();

/**
 * Schema tạo địa điểm mới — Whitelist nghiêm ngặt, từ chối mọi trường lạ
 */
export const createPlaceSchema = z.object({
  name: z.string({ required_error: 'Tên địa điểm là bắt buộc' }).trim().min(1, 'Tên không được để trống').max(255, 'Tên tối đa 255 ký tự'),
  category: z.nativeEnum(PlaceCategory, { errorMap: () => ({ message: 'Danh mục không hợp lệ' }) }),
  city: z.string({ required_error: 'Thành phố là bắt buộc' }).trim().min(1, 'Thành phố không được để trống').max(100, 'Thành phố tối đa 100 ký tự'),
  address: z.string().trim().max(500, 'Địa chỉ tối đa 500 ký tự').optional().nullable(),
  latitude: z.number().min(-90, 'Vĩ độ từ -90 đến 90').max(90, 'Vĩ độ từ -90 đến 90').optional().nullable(),
  longitude: z.number().min(-180, 'Kinh độ từ -180 đến 180').max(180, 'Kinh độ từ -180 đến 180').optional().nullable(),
  description: z.string().trim().max(5000, 'Mô tả tối đa 5000 ký tự').optional().nullable(),
  openingHours: openingHoursInputSchema,
  priceLevel: z.number().int().min(1, 'Mức giá từ 1 đến 4').max(4, 'Mức giá từ 1 đến 4').optional().nullable(),
  avgPriceVnd: z.number().int().min(0, 'Giá không được âm').max(2_000_000_000, 'Giá tối đa 2 tỷ VND').optional().nullable(),
  priceSource: z.nativeEnum(PriceSource, { errorMap: () => ({ message: 'Nguồn giá không hợp lệ' }) }).optional().nullable(),
  tags: z.array(z.string().trim().min(1).max(50)).max(30, 'Tối đa 30 nhãn').optional(),
  images: z.array(placeImageInputSchema).max(50, 'Tối đa 50 ảnh').optional().nullable(),
}).strict({ message: 'Chứa trường không được phép chỉnh sửa hoặc không tồn tại' });

/**
 * Schema cập nhật địa điểm — Chỉ các trường trong whitelist, không nhận rating/slug trực tiếp
 */
export const updatePlaceSchema = z.object({
  name: z.string().trim().min(1, 'Tên không được để trống').max(255, 'Tên tối đa 255 ký tự').optional(),
  category: z.nativeEnum(PlaceCategory, { errorMap: () => ({ message: 'Danh mục không hợp lệ' }) }).optional(),
  city: z.string().trim().min(1, 'Thành phố không được để trống').max(100, 'Thành phố tối đa 100 ký tự').optional(),
  address: z.string().trim().max(500, 'Địa chỉ tối đa 500 ký tự').optional().nullable(),
  latitude: z.number().min(-90, 'Vĩ độ từ -90 đến 90').max(90, 'Vĩ độ từ -90 đến 90').optional().nullable(),
  longitude: z.number().min(-180, 'Kinh độ từ -180 đến 180').max(180, 'Kinh độ từ -180 đến 180').optional().nullable(),
  description: z.string().trim().max(5000, 'Mô tả tối đa 5000 ký tự').optional().nullable(),
  openingHours: openingHoursInputSchema,
  priceLevel: z.number().int().min(1, 'Mức giá từ 1 đến 4').max(4, 'Mức giá từ 1 đến 4').optional().nullable(),
  avgPriceVnd: z.number().int().min(0, 'Giá không được âm').max(2_000_000_000, 'Giá tối đa 2 tỷ VND').optional().nullable(),
  priceSource: z.nativeEnum(PriceSource, { errorMap: () => ({ message: 'Nguồn giá không hợp lệ' }) }).optional().nullable(),
  tags: z.array(z.string().trim().min(1).max(50)).max(30, 'Tối đa 30 nhãn').optional(),
  images: z.array(placeImageInputSchema).max(50, 'Tối đa 50 ảnh').optional().nullable(),
}).strict({ message: 'Chứa trường không được phép chỉnh sửa (slug và rating được hệ thống tự động quản lý)' });

// ======================== Controllers ========================

export const listPlaces = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 20;
    const category = req.query.category as string;
    const city = req.query.city as string;
    const minRating = req.query.minRating as string;
    const maxPrice = req.query.maxPrice as string;
    const tags = req.query.tags as string;
    const search = req.query.search as string;
    const sort = (req.query.sort as string) || '-popularity';

    const where: Prisma.PlaceWhereInput = {};

    if (category) {
      where.category = category.toUpperCase() as PlaceCategory;
    }
    if (city) {
      const trimmedCity = city.trim();
      where.city =
        trimmedCity.length < 3
          ? { equals: trimmedCity, mode: 'insensitive' }
          : { contains: trimmedCity, mode: 'insensitive' };
    }
    if (minRating) {
      where.rating = { gte: parseFloat(minRating) };
    }
    if (maxPrice) {
      where.avgPriceVnd = { lte: parseInt(maxPrice) };
    }
    if (tags) {
      where.tags = { hasSome: tags.split(',') };
    }
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { address: { contains: search, mode: 'insensitive' } },
      ];
    }

    const orderBy: Prisma.PlaceOrderByWithRelationInput = {};
    const desc = sort.startsWith('-');
    const field = desc ? sort.substring(1) : sort;
    const dir: Prisma.SortOrder = desc ? 'desc' : 'asc';
    const nulls: Prisma.NullsOrder = 'last';

    if (field === 'popularity' || field === 'rating') {
      orderBy.rating = { sort: dir, nulls };
    } else if (field === 'createdAt') {
      orderBy.createdAt = dir;
    } else if (field === 'avgPriceVnd') {
      orderBy.avgPriceVnd = { sort: dir, nulls };
    }

    const places = await prisma.place.findMany({
      where,
      orderBy,
      skip: (page - 1) * limit,
      take: limit,
    });

    const total = await prisma.place.count({ where });

    res.json({
      data: places,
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

export const findNearbyPlaces = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const lat = parseFloat(req.query.lat as string);
    const lng = parseFloat(req.query.lng as string);
    const maxDistance = parseInt(req.query.maxDistance as string) || 50000;

    if (isNaN(lat) || isNaN(lng)) {
      return res.status(400).json({ error: 'lat and lng are required' });
    }

    const maxDeg = maxDistance / 111000;
    
    const rawPlaces = await prisma.place.findMany({
      where: {
        latitude: { gte: lat - maxDeg, lte: lat + maxDeg },
        longitude: { gte: lng - maxDeg, lte: lng + maxDeg },
      },
      take: 100,
    });
    
    const R = 6371e3;
    const d2r = Math.PI / 180;
    const filtered = rawPlaces.filter(p => {
      if (!p.latitude || !p.longitude) return false;
      const dLat = (p.latitude - lat) * d2r;
      const dLng = (p.longitude - lng) * d2r;
      const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
                Math.cos(lat * d2r) * Math.cos(p.latitude * d2r) *
                Math.sin(dLng / 2) * Math.sin(dLng / 2);
      const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      return R * c <= maxDistance;
    }).slice(0, 20);

    res.json({ data: filtered });
  } catch (error) {
    next(error);
  }
};

export const getAvailableCities = async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const grouped = await prisma.place.groupBy({
      by: ['city'],
      _count: { _all: true },
    });
    const cities = grouped
      .map((g) => ({ city: g.city, count: g._count._all }))
      .sort((a, b) => b.count - a.count);
    res.json({ data: cities });
  } catch (error) {
    next(error);
  }
};

export const getPlace = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { idOrSlug } = req.params;

    const place = await prisma.place.findFirst({
      where: { OR: [{ id: idOrSlug }, { slug: idOrSlug }] },
      include: {
        _count: {
          select: {
            reviews: { where: { status: 'APPROVED' } },
          },
        },
      },
    });

    if (!place) {
      return res.status(404).json({ error: 'Destination not found' });
    }

    const { _count, ...rest } = place;
    res.json({
      data: {
        ...rest,
        reviewCount: _count?.reviews ?? 0,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/destinations — Tạo mới địa điểm (Chỉ Admin)
 * Slug được máy chủ tự sinh từ Tên địa điểm. Rating do đánh giá sinh ra, không nhận từ client.
 */
export const createPlace = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = createPlaceSchema.safeParse(req.body);
    if (!parsed.success) {
      const firstError = parsed.error.issues[0];
      return res.status(400).json({
        error: firstError ? `${firstError.path.join('.')}: ${firstError.message}` : 'Dữ liệu không hợp lệ',
        details: parsed.error.issues,
      });
    }

    const { images, openingHours, ...validData } = parsed.data;
    const slug = await generateUniqueSlug(validData.name);
    const normalizedImages = normalizeImages(images);

    const place = await prisma.place.create({
      data: {
        ...validData,
        slug,
        openingHours: openingHours ? (openingHours as any) : Prisma.DbNull,
        images: normalizedImages ? (normalizedImages as any) : Prisma.DbNull,
        rating: null, // Rating được tính từ đánh giá, không gán tùy ý khi tạo
      },
    });

    res.status(201).json({ data: place });
  } catch (error) {
    next(error);
  }
};

/**
 * PUT /api/destinations/:id — Cập nhật địa điểm (Chỉ Admin)
 * Chỉ chấp nhận các trường trong whitelist.
 * Slug được máy chủ cập nhật tự động nếu đổi tên.
 * Rating tính từ đánh giá, không nhận từ client.
 */
export const updatePlace = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;

    const existingPlace = await prisma.place.findUnique({
      where: { id },
    });
    if (!existingPlace) {
      return res.status(404).json({ error: 'Không tìm thấy địa điểm để cập nhật' });
    }

    const parsed = updatePlaceSchema.safeParse(req.body);
    if (!parsed.success) {
      const firstError = parsed.error.issues[0];
      return res.status(400).json({
        error: firstError ? `${firstError.path.join('.')}: ${firstError.message}` : 'Dữ liệu không hợp lệ',
        details: parsed.error.issues,
      });
    }

    const updateData: Prisma.PlaceUpdateInput = {};
    const input = parsed.data;

    // 1. Cập nhật tên và tự động sinh slug mới trên máy chủ nếu tên thay đổi
    if (input.name !== undefined) {
      updateData.name = input.name;
      if (input.name !== existingPlace.name) {
        updateData.slug = await generateUniqueSlug(input.name, existingPlace.id);
      }
    }

    // 2. Các trường thông tin cơ bản
    if (input.category !== undefined) updateData.category = input.category;
    if (input.city !== undefined) updateData.city = input.city;
    if (input.address !== undefined) updateData.address = input.address;
    if (input.latitude !== undefined) updateData.latitude = input.latitude;
    if (input.longitude !== undefined) updateData.longitude = input.longitude;
    if (input.description !== undefined) updateData.description = input.description;
    if (input.openingHours !== undefined) {
      updateData.openingHours = input.openingHours ? (input.openingHours as any) : Prisma.DbNull;
    }

    // 3. Mức giá và chi phí
    if (input.priceLevel !== undefined) updateData.priceLevel = input.priceLevel;
    if (input.avgPriceVnd !== undefined) updateData.avgPriceVnd = input.avgPriceVnd;
    if (input.priceSource !== undefined) updateData.priceSource = input.priceSource;

    // 4. Nhãn tags
    if (input.tags !== undefined) updateData.tags = input.tags;

    // 5. Cấu trúc ảnh (nhiều ảnh gồm ảnh bìa và các ảnh chi tiết)
    if (input.images !== undefined) {
      const normalizedImages = normalizeImages(input.images);
      updateData.images = normalizedImages ? (normalizedImages as any) : Prisma.DbNull;
    }

    const place = await prisma.place.update({
      where: { id },
      data: updateData,
    });

    res.json({ data: place });
  } catch (error) {
    next(error);
  }
};

export const deletePlace = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const place = await prisma.place.delete({
      where: { id: req.params.id },
    });
    res.json({ message: 'Destination deleted', data: place });
  } catch (error) {
    next(error);
  }
};
