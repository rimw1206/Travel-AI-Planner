/**
 * Route Optimizer — Distance-Aware & Matrix-Based Itinerary Enhancement
 *
 * Sử dụng lat/lng từ DB để:
 * 1. Tính khoảng cách Haversine và quy đổi khoảng cách đường bộ thực tế (hệ số uốn lượn ~1.35x).
 * 2. Ước tính thời gian di chuyển theo ma trận tốc độ & phương tiện (ô tô, xe máy, đi bộ).
 * 3. Đánh dấu rõ ràng các chặng thiếu dữ liệu toạ độ GPS (không ngầm coi là 0 km).
 * 4. Tối ưu thứ tự các activity cùng loại trong ngày để giảm quãng đường di chuyển.
 * 5. Cung cấp ma trận thời gian di chuyển (Travel Time Matrix).
 *
 * Bước này chạy SAU Repair Engine, KHÔNG thay đổi place assignment,
 * chỉ reorder các activity có thể hoán đổi được.
 */

import {
  FinalDay,
  FinalActivity,
  DayRouteInfo,
  RouteSegment,
  VehicleMode,
  LegStatus,
} from "./types";
import { inferPlaceFeatures } from "./poiEnricher";

export { VehicleMode, LegStatus, RouteSegment, DayRouteInfo };

// ============================================================
// Constants & Haversine Distance (km)
// ============================================================

const EARTH_RADIUS_KM = 6371;

/**
 * Hệ số uốn lượn đường phố Việt Nam (khoảng cách đường thực tế / đường chim bay).
 * Trong đô thị Việt Nam (ngõ ngách, đường vòng, hệ thống ô bàn cờ), hệ số thực nghiệm dao động từ 1.3 - 1.4.
 */
export const ROAD_CIRCUITY_FACTOR = 1.35;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

/**
 * Tính khoảng cách đường chim bay giữa 2 điểm theo Haversine formula.
 * Trả về km. Nếu thiếu tọa độ → trả về 0.
 */
export function haversineKm(
  lat1: number | null | undefined,
  lng1: number | null | undefined,
  lat2: number | null | undefined,
  lng2: number | null | undefined
): number {
  if (lat1 == null || lng1 == null || lat2 == null || lng2 == null) return 0;

  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_KM * c;
}

// ============================================================
// Speed & Travel Time Matrix by Vehicle Mode
// ============================================================

/**
 * Ma trận ước lượng thời gian di chuyển theo khoảng cách đường bộ và phương tiện.
 * - Xe máy (bike): linh hoạt trong đô thị, đệm 2 phút (đội mũ, lấy/gửi xe).
 * - Ô tô / Taxi / GrabCar (car): tốc độ phụ thuộc cự ly & ùn tắc, đệm 4 phút (gọi xe, chờ đón, đỗ xe).
 * - Đi bộ (walking): ~4.5 km/h cho các chặng ngắn dưới 2 km.
 * - Xe buýt (bus): ~18 km/h + đệm 10 phút chờ xe.
 */
export function estimateTravelMinutes(
  roadKm: number,
  vehicle: VehicleMode = "car"
): number {
  if (roadKm <= 0.03) return 1; // Cùng địa điểm hoặc khoảng cách siêu ngắn

  switch (vehicle) {
    case "bike": {
      // Tốc độ xe máy theo dải cự ly
      let speedKmh = 20;
      if (roadKm >= 15) speedKmh = 42;
      else if (roadKm >= 6) speedKmh = 35;
      else if (roadKm >= 1.5) speedKmh = 28;
      else speedKmh = 20;

      const bufferMinutes = 2;
      return Math.max(2, Math.round(bufferMinutes + (roadKm / speedKmh) * 60));
    }

    case "walking": {
      const speedKmh = 4.5;
      return Math.max(1, Math.round((roadKm / speedKmh) * 60));
    }

    case "bus": {
      const speedKmh = 18;
      const bufferMinutes = 10;
      return Math.max(10, Math.round(bufferMinutes + (roadKm / speedKmh) * 60));
    }

    case "car":
    default: {
      // Tốc độ ô tô theo dải cự ly
      let speedKmh = 18;
      if (roadKm >= 20) speedKmh = 52;
      else if (roadKm >= 8) speedKmh = 36;
      else if (roadKm >= 2) speedKmh = 24;
      else speedKmh = 18;

      const bufferMinutes = 4;
      return Math.max(3, Math.round(bufferMinutes + (roadKm / speedKmh) * 60));
    }
  }
}

// ============================================================
// Leg Calculator
// ============================================================

/**
 * Tính toán chi tiết một chặng di chuyển (leg / segment) giữa 2 điểm.
 * Tự động đánh dấu rõ ràng chặng thiếu tọa độ (không trả về 0 km một cách mập mờ).
 */
export function calculateLegInfo(
  fromName: string,
  fromLat: number | null | undefined,
  fromLng: number | null | undefined,
  toName: string,
  toLat: number | null | undefined,
  toLng: number | null | undefined,
  primaryVehicle: VehicleMode = "car"
): RouteSegment {
  const fromMissing = fromLat == null || fromLng == null;
  const toMissing = toLat == null || toLng == null;

  // Trường hợp thiếu tọa độ: ĐÁNH DẤU RÕ RÀNG
  if (fromMissing || toMissing) {
    const missingNames: string[] = [];
    if (fromMissing) missingNames.push(`"${fromName}"`);
    if (toMissing) missingNames.push(`"${toName}"`);

    return {
      from: fromName,
      to: toName,
      fromCoords: { lat: fromLat ?? null, lng: fromLng ?? null },
      toCoords: { lat: toLat ?? null, lng: toLng ?? null },
      distanceKm: 0,
      crowFliesKm: 0,
      estimatedMinutes: 0,
      missingCoords: true,
      status: "missing_coords",
      warning: `Thiếu toạ độ GPS của ${missingNames.join(" và ")} — chưa thể ước tính khoảng cách & thời gian`,
      byVehicle: {
        car: { distanceKm: 0, estimatedMinutes: 0 },
        bike: { distanceKm: 0, estimatedMinutes: 0 },
      },
    };
  }

  // Trường hợp có toạ độ
  const crowKm = haversineKm(fromLat, fromLng, toLat, toLng);

  // Cùng toạ độ hoặc quá gần
  if (crowKm < 0.03) {
    return {
      from: fromName,
      to: toName,
      fromCoords: { lat: fromLat, lng: fromLng },
      toCoords: { lat: toLat, lng: toLng },
      distanceKm: 0,
      crowFliesKm: 0,
      estimatedMinutes: 1,
      missingCoords: false,
      status: "same_location",
      byVehicle: {
        car: { distanceKm: 0, estimatedMinutes: 1 },
        bike: { distanceKm: 0, estimatedMinutes: 1 },
        walking: { distanceKm: 0, estimatedMinutes: 1 },
      },
    };
  }

  // Quy đổi khoảng cách đường bộ thực tế theo hệ số uốn lượn
  const roadKm = Math.round(crowKm * ROAD_CIRCUITY_FACTOR * 100) / 100;
  const carMins = estimateTravelMinutes(roadKm, "car");
  const bikeMins = estimateTravelMinutes(roadKm, "bike");
  const walkMins = roadKm <= 2 ? estimateTravelMinutes(roadKm, "walking") : undefined;

  const primaryMins = primaryVehicle === "bike" ? bikeMins : carMins;

  return {
    from: fromName,
    to: toName,
    fromCoords: { lat: fromLat, lng: fromLng },
    toCoords: { lat: toLat, lng: toLng },
    distanceKm: roadKm,
    crowFliesKm: Math.round(crowKm * 100) / 100,
    estimatedMinutes: primaryMins,
    missingCoords: false,
    status: "calculated",
    byVehicle: {
      car: { distanceKm: roadKm, estimatedMinutes: carMins },
      bike: { distanceKm: roadKm, estimatedMinutes: bikeMins },
      ...(walkMins ? { walking: { distanceKm: roadKm, estimatedMinutes: walkMins } } : {}),
    },
  };
}

// ============================================================
// Travel Distance & Route Calculator
// ============================================================

/**
 * Tính route info cho 1 ngày dựa trên thứ tự activities.
 * Áp dụng ma trận thời gian thực tế theo đường bộ & phương tiện,
 * đồng thời đánh dấu chặng thiếu dữ liệu toạ độ.
 */
export function calculateDayRoute(
  activities: FinalActivity[],
  defaultVehicle: VehicleMode = "car"
): DayRouteInfo {
  if (activities.length <= 1) {
    return {
      totalDistanceKm: 0,
      estimatedTravelMinutes: 0,
      isEstimate: true,
      calculationMethod: "road_matrix_estimate",
      hasMissingCoords: false,
      missingCoordsLegs: 0,
      totalLegs: 0,
      validLegs: 0,
      segments: [],
      byVehicle: {
        car: { totalDistanceKm: 0, estimatedMinutes: 0 },
        bike: { totalDistanceKm: 0, estimatedMinutes: 0 },
      },
    };
  }

  const segments: RouteSegment[] = [];
  let totalDistanceKm = 0;
  let totalMinutes = 0;
  let carTotalMinutes = 0;
  let bikeTotalMinutes = 0;
  let missingCoordsLegs = 0;

  for (let i = 0; i < activities.length - 1; i++) {
    const from = activities[i];
    const to = activities[i + 1];

    const seg = calculateLegInfo(
      from.place.name,
      from.place.latitude,
      from.place.longitude,
      to.place.name,
      to.place.latitude,
      to.place.longitude,
      defaultVehicle
    );

    segments.push(seg);

    if (seg.missingCoords) {
      missingCoordsLegs++;
    } else {
      totalDistanceKm += seg.distanceKm;
      totalMinutes += seg.estimatedMinutes;
      carTotalMinutes += seg.byVehicle?.car.estimatedMinutes ?? seg.estimatedMinutes;
      bikeTotalMinutes += seg.byVehicle?.bike.estimatedMinutes ?? seg.estimatedMinutes;
    }
  }

  const totalLegs = activities.length - 1;
  const validLegs = totalLegs - missingCoordsLegs;
  const hasMissingCoords = missingCoordsLegs > 0;
  const roundedKm = Math.round(totalDistanceKm * 100) / 100;

  let warning: string | undefined;
  if (hasMissingCoords) {
    warning = `Có ${missingCoordsLegs}/${totalLegs} chặng thiếu toạ độ GPS (quãng đường thực tế có thể dài hơn).`;
  }

  return {
    totalDistanceKm: roundedKm,
    estimatedTravelMinutes: totalMinutes,
    isEstimate: true,
    calculationMethod: "road_matrix_estimate",
    hasMissingCoords,
    missingCoordsLegs,
    totalLegs,
    validLegs,
    warning,
    byVehicle: {
      car: { totalDistanceKm: roundedKm, estimatedMinutes: carTotalMinutes },
      bike: { totalDistanceKm: roundedKm, estimatedMinutes: bikeTotalMinutes },
    },
    segments,
  };
}

// ============================================================
// Travel Time Matrix Generator
// ============================================================

export interface MatrixPoint {
  id?: string;
  name: string;
  latitude: number | null | undefined;
  longitude: number | null | undefined;
}

export interface TravelTimeMatrixResult {
  points: MatrixPoint[];
  vehicles: VehicleMode[];
  circuityFactor: number;
  matrix: Array<
    Array<{
      fromIndex: number;
      toIndex: number;
      distanceKm: number;
      crowFliesKm: number;
      missingCoords: boolean;
      status: LegStatus;
      warning?: string;
      travelTimes: {
        car: number;
        bike: number;
        walking?: number;
      };
    }>
  >;
}

/**
 * Tạo ma trận thời gian & khoảng cách giữa một tập hợp các điểm.
 * Cung cấp dữ liệu theo từng phương tiện và đánh dấu rõ ô thiếu tọa độ.
 */
export function calculateTravelTimeMatrix(
  points: MatrixPoint[]
): TravelTimeMatrixResult {
  const n = points.length;
  const matrix: TravelTimeMatrixResult["matrix"] = [];

  for (let i = 0; i < n; i++) {
    const row = [];
    for (let j = 0; j < n; j++) {
      if (i === j) {
        row.push({
          fromIndex: i,
          toIndex: j,
          distanceKm: 0,
          crowFliesKm: 0,
          missingCoords: false,
          status: "same_location" as LegStatus,
          travelTimes: { car: 0, bike: 0, walking: 0 },
        });
      } else {
        const seg = calculateLegInfo(
          points[i].name,
          points[i].latitude,
          points[i].longitude,
          points[j].name,
          points[j].latitude,
          points[j].longitude
        );
        row.push({
          fromIndex: i,
          toIndex: j,
          distanceKm: seg.distanceKm,
          crowFliesKm: seg.crowFliesKm ?? 0,
          missingCoords: !!seg.missingCoords,
          status: seg.status ?? "calculated",
          warning: seg.warning,
          travelTimes: {
            car: seg.byVehicle?.car.estimatedMinutes ?? 0,
            bike: seg.byVehicle?.bike.estimatedMinutes ?? 0,
            walking: seg.byVehicle?.walking?.estimatedMinutes,
          },
        });
      }
    }
    matrix.push(row);
  }

  return {
    points,
    vehicles: ["car", "bike", "walking"],
    circuityFactor: ROAD_CIRCUITY_FACTOR,
    matrix,
  };
}

// ============================================================
// Swap Optimizer (cùng source type)
// ============================================================

/**
 * Nhóm các slot có thể hoán đổi:
 * - Các activity slots cùng source (VD: morning_activity + afternoon_activity đều từ ATTRACTIONS)
 * - KHÔNG hoán đổi meal slots (breakfast/lunch/dinner có ràng buộc riêng)
 */
const SWAPPABLE_GROUPS: string[][] = [
  ["morning_activity", "afternoon_activity"], // cả 2 từ ATTRACTIONS
];

/**
 * Tính tổng khoảng cách của một chuỗi activities.
 * Xử lý an toàn khi thiếu toạ độ: không gán 0 để tránh thuật toán tham lam swap nhầm.
 */
function totalDistance(activities: FinalActivity[]): number {
  let total = 0;
  for (let i = 0; i < activities.length - 1; i++) {
    const p1 = activities[i].place;
    const p2 = activities[i + 1].place;

    if (
      p1.latitude == null ||
      p1.longitude == null ||
      p2.latitude == null ||
      p2.longitude == null
    ) {
      // Phạt nhẹ nếu thiếu toạ độ để không gom các điểm thiếu toạ độ về cạnh nhau
      total += 10;
    } else {
      total += haversineKm(p1.latitude, p1.longitude, p2.latitude, p2.longitude);
    }
  }
  return total;
}

function isCompatibleWithSlot(place: any, targetSlot: string): boolean {
  const feat = inferPlaceFeatures(place);
  if (!feat.best_time || feat.best_time.length === 0) return true;
  if (targetSlot === "morning_activity") {
    return feat.best_time.includes("morning");
  }
  if (targetSlot === "afternoon_activity") {
    // Nếu điểm chỉ đi sáng sớm (săn mây, ngắm bình minh), cấm swap sang buổi chiều
    if (feat.best_time.length === 1 && feat.best_time[0] === "morning") return false;
    return feat.best_time.includes("afternoon");
  }
  return true;
}

/**
 * Thử hoán đổi các activity trong cùng swappable group để giảm tổng quãng đường.
 * Chỉ swap nếu kết quả tốt hơn (greedy) và cả 2 điểm đều có toạ độ hợp lệ.
 */
function optimizeDayOrder(activities: FinalActivity[]): FinalActivity[] {
  if (activities.length <= 2) return activities;

  const result = [...activities];
  let improved = true;

  while (improved) {
    improved = false;
    for (const group of SWAPPABLE_GROUPS) {
      // Tìm indices của các slot trong group
      const indices = result
        .map((a, idx) => ({ slot: a.slot, idx }))
        .filter((x) => group.includes(x.slot))
        .map((x) => x.idx);

      if (indices.length < 2) continue;

      // Thử tất cả các cặp swap
      for (let i = 0; i < indices.length - 1; i++) {
        for (let j = i + 1; j < indices.length; j++) {
          const idxA = indices[i];
          const idxB = indices[j];

          // Không swap nếu 1 trong 2 điểm thiếu toạ độ hoặc vi phạm khung thời gian phù hợp (best_time)
          if (
            result[idxA].place.latitude == null ||
            result[idxA].place.longitude == null ||
            result[idxB].place.latitude == null ||
            result[idxB].place.longitude == null ||
            !isCompatibleWithSlot(result[idxA].place, result[idxB].slot) ||
            !isCompatibleWithSlot(result[idxB].place, result[idxA].slot)
          ) {
            continue;
          }

          const before = totalDistance(result);

          // Swap
          [result[idxA], result[idxB]] = [result[idxB], result[idxA]];
          // Giữ nguyên time/slot metadata và xoá cảnh báo cũ dính slot cũ
          const tmpTime = result[idxA].time;
          const tmpSlot = result[idxA].slot;
          result[idxA] = {
            ...result[idxA],
            time: result[idxB].time,
            slot: result[idxB].slot,
          };
          delete result[idxA].scheduleIssue;
          result[idxB] = { ...result[idxB], time: tmpTime, slot: tmpSlot };
          delete result[idxB].scheduleIssue;

          const after = totalDistance(result);

          if (after < before - 0.01) {
            // Swap cải thiện → giữ
            improved = true;
          } else {
            // Swap không cải thiện → hoàn tác
            const tmpTime2 = result[idxA].time;
            const tmpSlot2 = result[idxA].slot;
            result[idxA] = {
              ...result[idxA],
              time: result[idxB].time,
              slot: result[idxB].slot,
            };
            result[idxB] = { ...result[idxB], time: tmpTime2, slot: tmpSlot2 };
            [result[idxA], result[idxB]] = [result[idxB], result[idxA]];
          }
        }
      }
    }
  }

  return result;
}

// ============================================================
// Main: Optimize Route
// ============================================================

export interface OptimizedDay extends FinalDay {
  route: DayRouteInfo;
}

/**
 * Chạy route optimization cho toàn bộ itinerary.
 * 1. Swap-optimize activities trong mỗi ngày.
 * 2. Tính route info (distance, time, segments, đánh dấu chặng thiếu toạ độ).
 */
export function optimizeRoute(
  days: FinalDay[],
  vehicle: VehicleMode = "car"
): OptimizedDay[] {
  return days.map((day) => {
    // Step 1: Optimize activity order
    const optimizedActivities = optimizeDayOrder(day.activities);

    // Step 2: Calculate realistic route info with vehicle & matrix
    const route = calculateDayRoute(optimizedActivities, vehicle);

    return {
      ...day,
      activities: optimizedActivities,
      route,
    };
  });
}

// ============================================================
// Distance-Aware Candidate Scoring (cho Repair Engine dùng)
// ============================================================

/**
 * Sắp xếp candidates theo khoảng cách tới điểm tham chiếu (điểm trước đó trong lịch trình).
 * Candidate gần hơn sẽ được ưu tiên.
 * Nếu candidate thiếu tọa độ, xếp xuống cuối cùng (Infinity) thay vì gán 0.
 */
export function sortByProximity<
  T extends { latitude: number | null | undefined; longitude: number | null | undefined }
>(candidates: T[], refLat: number | null | undefined, refLng: number | null | undefined): T[] {
  if (refLat == null || refLng == null) return candidates;

  return [...candidates].sort((a, b) => {
    const distA =
      a.latitude == null || a.longitude == null
        ? Infinity
        : haversineKm(refLat, refLng, a.latitude, a.longitude);
    const distB =
      b.latitude == null || b.longitude == null
        ? Infinity
        : haversineKm(refLat, refLng, b.latitude, b.longitude);
    return distA - distB;
  });
}
