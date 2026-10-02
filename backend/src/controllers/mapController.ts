import { Request, Response, NextFunction } from 'express';
import vietmapService from '../services/vietmapService';

export const getDirections = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { waypoints, vehicle = 'car' } = req.body;

    if (!waypoints || !Array.isArray(waypoints) || waypoints.length < 2) {
      return res.status(400).json({
        error: 'At least 2 waypoints required',
        example: {
          waypoints: [
            { lat: 21.0285, lng: 105.8529 },
            { lat: 16.0544, lng: 108.2478 },
          ],
          vehicle: 'car',
        },
      });
    }

    const route = await vietmapService.getDirections(waypoints, vehicle);

    if (!route) {
      return res.status(404).json({ error: 'No route found' });
    }

    const costEstimate = vietmapService.estimateTravelCost(parseFloat(route.distanceKm), vehicle);

    res.json({
      data: {
        ...route,
        costEstimate,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const geocode = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { address } = req.query;
    if (!address) {
      return res.status(400).json({ error: 'address query parameter is required' });
    }
    const results = await vietmapService.geocode(address as string);
    res.json({ data: results });
  } catch (error) {
    next(error);
  }
};

export const reverseGeocode = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { lat, lng } = req.query;
    if (!lat || !lng) {
      return res.status(400).json({ error: 'lat and lng are required' });
    }
    const result = await vietmapService.reverseGeocode(parseFloat(lat as string), parseFloat(lng as string));
    res.json({ data: result });
  } catch (error) {
    next(error);
  }
};

export const autocomplete = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { text, lat, lng, size } = req.query;
    if (!text) {
      return res.status(400).json({ error: 'text query parameter is required' });
    }
    const results = await vietmapService.autocomplete(text as string, {
      lat: lat ? parseFloat(lat as string) : undefined,
      lng: lng ? parseFloat(lng as string) : undefined,
      size: size ? parseInt(size as string) : 10,
    });
    res.json({ data: results });
  } catch (error) {
    next(error);
  }
};

export const distanceMatrix = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { origins, destinations } = req.body;
    if (!origins || !destinations || origins.length === 0 || destinations.length === 0) {
      return res.status(400).json({
        error: 'origins and destinations arrays are required',
        example: {
          origins: [{ lat: 21.0285, lng: 105.8529 }],
          destinations: [
            { lat: 16.0544, lng: 108.2478 },
            { lat: 10.7725, lng: 106.6980 },
          ],
        },
      });
    }
    const matrix = await vietmapService.distanceMatrix(origins, destinations);
    res.json({ data: matrix });
  } catch (error) {
    next(error);
  }
};

export const travelCost = (req: Request, res: Response) => {
  const { distanceKm, vehicle = 'car' } = req.body;
  if (!distanceKm) {
    return res.status(400).json({ error: 'distanceKm is required' });
  }
  const estimate = vietmapService.estimateTravelCost(parseFloat(distanceKm), vehicle);
  res.json({ data: estimate });
};
