import { Request, Response, NextFunction } from 'express';
import { prisma } from '../db/prismaClient';
import { Prisma, PlaceCategory } from '@prisma/client';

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
      where.city = { contains: city, mode: 'insensitive' };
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
      where.name = { contains: search, mode: 'insensitive' };
    }

    // Postgres mặc định NULLS FIRST khi DESC, nên nếu không ép null xuống cuối
    // thì "-rating"/"avgPriceVnd" sẽ trả về hàng loạt bản ghi chưa có dữ liệu.
    const orderBy: Prisma.PlaceOrderByWithRelationInput = {};
    const desc = sort.startsWith('-');
    const field = desc ? sort.substring(1) : sort;
    const dir: Prisma.SortOrder = desc ? 'desc' : 'asc';
    const nulls: Prisma.NullsOrder = 'last';

    if (field === 'popularity' || field === 'rating') {
      orderBy.rating = { sort: dir, nulls };
    } else if (field === 'createdAt') {
      orderBy.createdAt = dir; // createdAt luôn có giá trị nên không cần nulls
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
      take: 100
    });
    
    const R = 6371e3;
    const d2r = Math.PI/180;
    const filtered = rawPlaces.filter(p => {
      if (!p.latitude || !p.longitude) return false;
      const dLat = (p.latitude - lat) * d2r;
      const dLng = (p.longitude - lng) * d2r;
      const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
                Math.cos(lat*d2r) * Math.cos(p.latitude*d2r) *
                Math.sin(dLng/2) * Math.sin(dLng/2);
      const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
      return R * c <= maxDistance;
    }).slice(0, 20);

    res.json({ data: filtered });
  } catch (error) {
    next(error);
  }
};

export const getPlace = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { idOrSlug } = req.params;
    let place;

    if (idOrSlug.match(/^[0-9a-fA-F]{24,25}$/) || idOrSlug.startsWith('c')) {
      place = await prisma.place.findFirst({
        where: { OR: [{ id: idOrSlug }, { slug: idOrSlug }] }
      });
    } else {
      place = await prisma.place.findFirst({
        where: { OR: [{ id: idOrSlug }, { slug: idOrSlug }] }
      });
    }

    if (!place) {
      return res.status(404).json({ error: 'Destination not found' });
    }

    res.json({ data: place });
  } catch (error) {
    next(error);
  }
};

export const createPlace = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = req.body;
    if (!data.slug && data.name) {
      data.slug = data.name
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '');
    }
    const place = await prisma.place.create({ data });
    res.status(201).json({ data: place });
  } catch (error) {
    next(error);
  }
};

export const updatePlace = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const body = req.body;

    const data: Prisma.PlaceUpdateInput = {};
    if (typeof body.name === 'string') data.name = body.name.trim();
    if (typeof body.slug === 'string') data.slug = body.slug.trim();
    if (body.category && Object.values(PlaceCategory).includes(body.category)) {
      data.category = body.category as PlaceCategory;
    }
    if (typeof body.city === 'string') data.city = body.city.trim();
    if (body.address !== undefined) data.address = body.address ? String(body.address).trim() : null;
    if (body.latitude !== undefined) {
      data.latitude = body.latitude === null || body.latitude === '' ? null : Number(body.latitude);
    }
    if (body.longitude !== undefined) {
      data.longitude = body.longitude === null || body.longitude === '' ? null : Number(body.longitude);
    }
    if (body.description !== undefined) {
      data.description = body.description ? String(body.description).trim() : null;
    }
    if (body.images !== undefined) data.images = body.images;
    if (Array.isArray(body.tags)) data.tags = body.tags;
    if (body.priceLevel !== undefined) {
      data.priceLevel = body.priceLevel === null ? null : Number(body.priceLevel);
    }
    if (body.avgPriceVnd !== undefined) {
      data.avgPriceVnd = body.avgPriceVnd === null ? null : Number(body.avgPriceVnd);
    }
    if (body.priceSource !== undefined) data.priceSource = body.priceSource;
    if (body.rating !== undefined) {
      data.rating = body.rating === null ? null : Number(body.rating);
    }
    if (body.openingHours !== undefined) data.openingHours = body.openingHours;
    if (body.features !== undefined) data.features = body.features;
    if (body.details !== undefined) data.details = body.details;

    const place = await prisma.place.update({
      where: { id },
      data,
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
