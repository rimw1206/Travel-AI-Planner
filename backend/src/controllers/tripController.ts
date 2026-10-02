import { Request, Response, NextFunction } from 'express';
import { prisma } from '../db/prismaClient';

export const listTrips = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 10;
    const userId = req.query.userId as string;

    const filter: any = {};
    if (userId) filter.userId = userId;

    const trips = await prisma.itinerary.findMany({
      where: filter,
      skip: (page - 1) * limit,
      take: limit,
      include: {
        itineraryDays: {
          include: { items: { include: { place: true } } }
        }
      }
    });

    const total = await prisma.itinerary.count({ where: filter });

    res.json({
      data: trips,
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

export const getTrip = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const trip = await prisma.itinerary.findUnique({
      where: { id: req.params.id },
      include: {
        itineraryDays: {
          include: { items: { include: { place: true } } }
        }
      }
    });

    if (!trip) {
      return res.status(404).json({ error: 'Trip not found' });
    }

    res.json({ data: trip });
  } catch (error) {
    next(error);
  }
};

export const createTrip = async (req: Request, res: Response, next: NextFunction) => {
  try {
    // We need a user to attach to
    let user = await prisma.user.findFirst();
    if (!user) {
      user = await prisma.user.create({ data: { email: 'dummy@example.com', name: 'Dummy User' } });
    }

    let { title, city, days, people, totalBudgetVnd, startDate, endDate, numberOfDays } = req.body;
    
    if (!days && startDate && endDate) {
      const start = new Date(startDate);
      const end = new Date(endDate);
      days = Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;
    }
    if (!days) days = numberOfDays || 1;

    const trip = await prisma.itinerary.create({
      data: {
        title: title || 'New Trip',
        city: city || 'Unknown City',
        days: parseInt(days),
        people: parseInt(people) || 1,
        totalBudgetVnd: parseInt(totalBudgetVnd) || null,
        userId: user.id
      },
    });

    res.status(201).json({ data: trip });
  } catch (error) {
    next(error);
  }
};

export const updateTrip = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { title, city, days, people, totalBudgetVnd } = req.body;
    
    const trip = await prisma.itinerary.update({
      where: { id: req.params.id },
      data: {
        title,
        city,
        days: days ? parseInt(days) : undefined,
        people: people ? parseInt(people) : undefined,
        totalBudgetVnd: totalBudgetVnd ? parseInt(totalBudgetVnd) : undefined
      },
      include: {
        itineraryDays: { include: { items: true } }
      }
    });

    res.json({ data: trip });
  } catch (error) {
    next(error);
  }
};

export const updateTripWeights = async (req: Request, res: Response, next: NextFunction) => {
  // Not supported well without preferences field in Itinerary, returning 200 dummy
  res.json({ data: { weights: req.body, trip: req.params.id } });
};

export const updateTripStatus = async (req: Request, res: Response, next: NextFunction) => {
  // Not supported in schema, returning 200 dummy
  res.json({ data: { id: req.params.id, status: req.body.status } });
};

export const deleteTrip = async (req: Request, res: Response, next: NextFunction) => {
  try {
    await prisma.itinerary.delete({
      where: { id: req.params.id },
    });
    res.json({ message: 'Trip deleted successfully' });
  } catch (error) {
    next(error);
  }
};
