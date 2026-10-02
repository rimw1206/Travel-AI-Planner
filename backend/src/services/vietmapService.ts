import axios from 'axios';
type AxiosInstance = any;
// import config from '../config'; // Assuming config exists, or use process.env
const config = { vietmapApiKey: process.env.VIETMAP_API_KEY || '' };

const VIETMAP_BASE_URL = 'https://maps.vietmap.vn/api';

export interface Waypoint {
  lat: number;
  lng: number;
}

export interface RouteInfo {
  distance: number;
  distanceKm: string;
  duration: number;
  durationMinutes: number;
  geometry: any;
  instructions: any[];
  bbox: any;
}

export interface GeocodeResult {
  name: string;
  label: string;
  coordinates: Waypoint;
  confidence: number;
  region: string;
  county: string;
  country: string;
}

export interface ReverseGeocodeResult {
  name: string;
  label: string;
  street: string;
  city: string;
  province: string;
  coordinates: Waypoint;
}

export interface AutocompleteResult {
  name: string;
  label: string;
  coordinates: Waypoint;
  type: string;
  region: string;
}

export class VietMapService {
  private apiKey: string;
  private client: AxiosInstance;

  constructor() {
    this.apiKey = config.vietmapApiKey;
    this.client = axios.create({
      baseURL: VIETMAP_BASE_URL,
      timeout: 10000,
    });
  }

  async getDirections(waypoints: Waypoint[], vehicle: string = 'car'): Promise<RouteInfo | null> {
    try {
      const points = waypoints.map(w => `point=${w.lat},${w.lng}`).join('&');
      const response = await this.client.get(`/route`, {
        params: {
          api_version: '1.1',
          apikey: this.apiKey,
          vehicle,
          points_encoded: false,
        },
        paramsSerializer: (params: any) => {
          const base = Object.entries(params)
            .map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`)
            .join('&');
          return `${base}&${points}`;
        },
      });

      if (!response.data || !response.data.paths || response.data.paths.length === 0) {
        return null;
      }

      const path = response.data.paths[0];
      return {
        distance: path.distance, // meters
        distanceKm: (path.distance / 1000).toFixed(2),
        duration: path.time, // milliseconds
        durationMinutes: Math.round(path.time / 60000),
        geometry: path.points,
        instructions: path.instructions || [],
        bbox: path.bbox,
      };
    } catch (error: any) {
      console.error('VietMap Directions Error:', error.message);
      throw new Error(`Failed to get directions: ${error.message}`);
    }
  }

  async geocode(address: string): Promise<GeocodeResult[]> {
    try {
      const response = await this.client.get(`/search/v3`, {
        params: {
          apikey: this.apiKey,
          text: address,
          size: 5,
          focus_point_lat: 16.0,
          focus_point_lon: 106.0,
        },
      });

      if (!response.data || !response.data.features || response.data.features.length === 0) {
        return [];
      }

      return response.data.features.map((feature: any) => ({
        name: feature.properties.name || feature.properties.label,
        label: feature.properties.label,
        coordinates: {
          lat: feature.geometry.coordinates[1],
          lng: feature.geometry.coordinates[0],
        },
        confidence: feature.properties.confidence,
        region: feature.properties.region,
        county: feature.properties.county,
        country: feature.properties.country,
      }));
    } catch (error: any) {
      console.error('VietMap Geocode Error:', error.message);
      throw new Error(`Failed to geocode: ${error.message}`);
    }
  }

  async reverseGeocode(lat: number, lng: number): Promise<ReverseGeocodeResult | null> {
    try {
      const response = await this.client.get(`/reverse/v3`, {
        params: {
          apikey: this.apiKey,
          point_lat: lat,
          point_lon: lng,
          size: 1,
        },
      });

      if (!response.data || !response.data.features || response.data.features.length === 0) {
        return null;
      }

      const feature = response.data.features[0];
      return {
        name: feature.properties.name,
        label: feature.properties.label,
        street: feature.properties.street,
        city: feature.properties.localadmin || feature.properties.county,
        province: feature.properties.region,
        coordinates: {
          lat: feature.geometry.coordinates[1],
          lng: feature.geometry.coordinates[0],
        },
      };
    } catch (error: any) {
      console.error('VietMap Reverse Geocode Error:', error.message);
      throw new Error(`Failed to reverse geocode: ${error.message}`);
    }
  }

  async autocomplete(text: string, options: { size?: number; lat?: number; lng?: number } = {}): Promise<AutocompleteResult[]> {
    try {
      const params: any = {
        apikey: this.apiKey,
        text,
        size: options.size || 10,
      };

      if (options.lat && options.lng) {
        params.focus_point_lat = options.lat;
        params.focus_point_lon = options.lng;
      }

      const response = await this.client.get(`/autocomplete/v3`, {
        params,
      });

      if (!response.data || !response.data.features) {
        return [];
      }

      return response.data.features.map((feature: any) => ({
        name: feature.properties.name,
        label: feature.properties.label,
        coordinates: {
          lat: feature.geometry.coordinates[1],
          lng: feature.geometry.coordinates[0],
        },
        type: feature.properties.layer,
        region: feature.properties.region,
      }));
    } catch (error: any) {
      console.error('VietMap Autocomplete Error:', error.message);
      throw new Error(`Failed to autocomplete: ${error.message}`);
    }
  }

  async distanceMatrix(origins: Waypoint[], destinations: Waypoint[]) {
    try {
      const matrix = [];

      for (const origin of origins) {
        const row = [];
        for (const dest of destinations) {
          try {
            const route = await this.getDirections([origin, dest]);
            row.push({
              distance: route ? route.distance : null,
              distanceKm: route ? route.distanceKm : null,
              duration: route ? route.duration : null,
              durationMinutes: route ? route.durationMinutes : null,
            });
          } catch {
            row.push({ distance: null, distanceKm: null, duration: null, durationMinutes: null });
          }
        }
        matrix.push(row);
      }

      return {
        origins: origins.length,
        destinations: destinations.length,
        matrix,
      };
    } catch (error: any) {
      console.error('VietMap Distance Matrix Error:', error.message);
      throw new Error(`Failed to calculate distance matrix: ${error.message}`);
    }
  }

  estimateTravelCost(distanceKm: number, vehicle: string = 'car') {
    const costPerKm: Record<string, number> = {
      car: 8000,
      bike: 4000,
      bus: 1500,
      train: 2000,
      flight: 3000,
    };

    const rate = costPerKm[vehicle] || costPerKm.car;
    const baseFare = vehicle === 'car' ? 12000 : vehicle === 'bike' ? 12000 : 0;

    return {
      vehicle,
      distanceKm: Number(distanceKm),
      estimatedCost: Math.round(baseFare + distanceKm * rate),
      currency: 'VND',
      note: 'Ước tính chi phí. Giá thực tế có thể khác.',
    };
  }
}

export default new VietMapService();
