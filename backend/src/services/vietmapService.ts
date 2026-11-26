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
  private client: AxiosInstance;

  constructor() {
    this.client = axios.create({
      baseURL: VIETMAP_BASE_URL,
      timeout: 10000,
    });
  }

  private getApiKey(): string {
    return process.env.VIETMAP_API_KEY || config.vietmapApiKey || '';
  }

  async getDirections(waypoints: Waypoint[], vehicle: string = 'car'): Promise<RouteInfo | null> {
    try {
      const apiKey = this.getApiKey();
      const points = waypoints.map(w => `point=${w.lat},${w.lng}`).join('&');
      const response = await this.client.get(`/route`, {
        params: {
          api_version: '1.1',
          apikey: apiKey,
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
      // VietMap API:
      // - Nếu time > 10,000,000 hoặc là ms -> time / 60000
      // - Tuy nhiên một số phiên bản trả về time tính bằng giây (seconds) hoặc ms.
      // Kiểm tra tính hợp lý theo cự ly: Với quãng đường distance (m), tốc độ trung bình ~30-50 km/h:
      // durationMinutes hợp lý sẽ trong khoảng (distance / 1000) / 60h đến (distance / 1000) / 10h * 60m.
      let durationMinutes = Math.round(path.time / 60000);
      if (durationMinutes > 600 && path.distance < 500_000) {
        // Nếu time tính bằng giây hoặc trả về quá lớn bất thường
        if (Math.round(path.time / 3600) < 500) {
          // Khả năng time đang tính bằng giây
          const minsFromSec = Math.round(path.time / 60);
          if (minsFromSec > 0 && minsFromSec < 1000) {
            durationMinutes = minsFromSec;
          }
        }
      }

      // Bảo vệ: Nếu durationMinutes quá phi lý so với quãng đường (ví dụ 270km mà mất 4251 phút ~ 70 tiếng):
      const distKm = path.distance / 1000;
      if (distKm > 0) {
        const avgSpeed = distKm / (durationMinutes / 60);
        // Vận tốc trung bình ô tô/xe máy ở Việt Nam: 20km/h - 70km/h. Nếu < 10km/h thì chuẩn hóa lại
        if (avgSpeed < 8) {
          const normalSpeed = vehicle === 'bike' ? 32 : 36;
          durationMinutes = Math.max(2, Math.round((distKm / normalSpeed) * 60));
        }
      }

      return {
        distance: path.distance, // meters
        distanceKm: (path.distance / 1000).toFixed(2),
        duration: path.time,
        durationMinutes,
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
      const apiKey = this.getApiKey();
      const response = await this.client.get(`/search/v3`, {
        params: {
          apikey: apiKey,
          text: address,
          size: 5,
        },
      });

      const list = Array.isArray(response.data) ? response.data : response.data?.data || [];
      if (!list || list.length === 0) {
        return [];
      }

      const results: GeocodeResult[] = [];
      // Lấy chi tiết cho tối đa 3 kết quả để có toạ độ lat/lng chính xác từ place detail
      for (const item of list.slice(0, 3)) {
        let lat = item.lat || 0;
        let lng = item.lng || 0;

        if ((!lat || !lng) && item.ref_id) {
          try {
            const detailRes = await this.client.get(`/place/v3`, {
              params: { apikey: apiKey, refid: item.ref_id },
            });
            if (detailRes.data?.lat && detailRes.data?.lng) {
              lat = detailRes.data.lat;
              lng = detailRes.data.lng;
            }
          } catch {
            // bỏ qua lỗi nếu không gọi được detail
          }
        }

        results.push({
          name: item.name || item.display || address,
          label: item.display || item.address || item.name || '',
          coordinates: { lat, lng },
          confidence: item.confidence || 1,
          region: item.boundaries?.[0]?.name || '',
          county: item.boundaries?.[1]?.name || '',
          country: 'Vietnam',
        });
      }

      return results;
    } catch (error: any) {
      console.error('VietMap Geocode Error:', error.message);
      throw new Error(`Failed to geocode: ${error.message}`);
    }
  }

  async reverseGeocode(lat: number, lng: number): Promise<ReverseGeocodeResult | null> {
    try {
      const apiKey = this.getApiKey();
      const response = await this.client.get(`/reverse/v3`, {
        params: {
          apikey: apiKey,
          lat,
          lng,
          size: 1,
        },
      });

      const list = Array.isArray(response.data) ? response.data : response.data?.data || [];
      if (!list || list.length === 0) {
        return null;
      }

      const item = list[0];
      return {
        name: item.name || item.display || '',
        label: item.display || item.address || item.name || '',
        street: item.street || item.address || '',
        city: item.city || item.boundaries?.find((b: any) => b.type === 1)?.name || '',
        province: item.province || item.boundaries?.find((b: any) => b.type === 0)?.name || '',
        coordinates: {
          lat: item.lat || lat,
          lng: item.lng || lng,
        },
      };
    } catch (error: any) {
      console.error('VietMap Reverse Geocode Error:', error.message);
      throw new Error(`Failed to reverse geocode: ${error.message}`);
    }
  }

  async autocomplete(text: string, options: { size?: number; lat?: number; lng?: number } = {}): Promise<AutocompleteResult[]> {
    try {
      const apiKey = this.getApiKey();
      const params: any = {
        apikey: apiKey,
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

      const list = Array.isArray(response.data) ? response.data : response.data?.data || [];
      return list.map((item: any) => ({
        name: item.name || item.display || '',
        label: item.display || item.address || item.name || '',
        coordinates: {
          lat: item.lat || 0,
          lng: item.lng || 0,
        },
        type: item.type || 'place',
        region: item.boundaries?.[0]?.name || '',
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
