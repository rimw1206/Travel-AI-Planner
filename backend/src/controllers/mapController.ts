import { Request, Response, NextFunction } from 'express';
import vietmapService from '../services/vietmapService';
import {
  calculateTravelTimeMatrix,
  calculateLegInfo,
  VehicleMode,
} from '../services/planner/routeOptimizer';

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
    const { origins, destinations, vehicle = 'car' } = req.body;
    if (!origins || !destinations || origins.length === 0 || destinations.length === 0) {
      return res.status(400).json({
        error: 'origins and destinations arrays are required',
        example: {
          origins: [{ lat: 21.0285, lng: 105.8529, name: 'Điểm xuất phát' }],
          destinations: [
            { lat: 16.0544, lng: 108.2478, name: 'Đà Nẵng' },
            { lat: 10.7725, lng: 106.6980, name: 'TP.HCM' },
          ],
        },
      });
    }

    try {
      const matrix = await vietmapService.distanceMatrix(origins, destinations);
      return res.json({ data: matrix, source: 'vietmap' });
    } catch (_err) {
      // Fallback về ma trận tính toán theo mô hình đường bộ thực tế (hệ số uốn lượn + tốc độ phương tiện)
      const matrix = origins.map((orig: any) =>
        destinations.map((dest: any) => {
          const leg = calculateLegInfo(
            orig.name || 'Điểm đi',
            orig.lat,
            orig.lng,
            dest.name || 'Điểm đến',
            dest.lat,
            dest.lng,
            vehicle as VehicleMode
          );
          return {
            distance: leg.distanceKm * 1000,
            distanceKm: leg.distanceKm.toFixed(2),
            duration: leg.estimatedMinutes * 60000,
            durationMinutes: leg.estimatedMinutes,
            missingCoords: leg.missingCoords,
            status: leg.status,
            warning: leg.warning,
            byVehicle: leg.byVehicle,
          };
        })
      );

      return res.json({
        data: {
          origins: origins.length,
          destinations: destinations.length,
          matrix,
        },
        source: 'road_matrix_estimate',
        isEstimate: true,
      });
    }
  } catch (error) {
    next(error);
  }
};

/** POST /api/map/time-matrix — Ma trận thời gian di chuyển theo phương tiện */
export const travelTimeMatrix = (req: Request, res: Response) => {
  const { points } = req.body;
  if (!points || !Array.isArray(points) || points.length < 2) {
    return res.status(400).json({
      error: 'points array with at least 2 items required',
      example: {
        points: [
          { name: 'Khách sạn', latitude: 16.0678, longitude: 108.2208 },
          { name: 'Cầu Rồng', latitude: 16.0612, longitude: 108.2269 },
          { name: 'Bà Nà Hills', latitude: null, longitude: null },
        ],
      },
    });
  }

  const result = calculateTravelTimeMatrix(points);
  res.json({
    data: result,
    isEstimate: true,
    message: 'Ma trận thời gian ước tính theo mạng lưới đường bộ và phương tiện di chuyển',
  });
};

export const travelCost = (req: Request, res: Response) => {
  const { distanceKm, vehicle = 'car' } = req.body;
  if (!distanceKm) {
    return res.status(400).json({ error: 'distanceKm is required' });
  }
  const estimate = vietmapService.estimateTravelCost(parseFloat(distanceKm), vehicle);
  res.json({ data: estimate });
};
