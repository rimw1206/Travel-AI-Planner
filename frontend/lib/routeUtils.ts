/**
 * Route Utils — Tính toán thông tin tuyến đường thực tế phía frontend.
 *
 * 1. Dùng công thức Haversine và quy đổi khoảng cách đường bộ thực tế (hệ số uốn lượn ~1.35x).
 * 2. Ước tính thời gian di chuyển theo ma trận tốc độ & phương tiện (ô tô, xe máy, đi bộ).
 * 3. Đánh dấu rõ ràng các chặng thiếu dữ liệu toạ độ GPS (không bỏ qua hay ngầm coi là 0 km).
 * 4. Đồng bộ logic với backend routeOptimizer để kết quả nhất quán.
 */

import type {
  Activity,
  DayPlan,
  DayRouteInfo,
  RouteSegment,
  VehicleMode,
  LegStatus,
} from "./types";

const EARTH_RADIUS_KM = 6371;

/**
 * Hệ số uốn lượn đường phố Việt Nam (khoảng cách đường thực tế / đường chim bay).
 */
export const ROAD_CIRCUITY_FACTOR = 1.35;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

/** Haversine distance (km). Trả về 0 nếu thiếu toạ độ. */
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
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return EARTH_RADIUS_KM * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Ước tính thời gian di chuyển thực tế (phút) theo cự ly và phương tiện.
 */
export function estimateTravelMinutes(
  roadKm: number,
  vehicle: VehicleMode = "car"
): number {
  if (roadKm <= 0.03) return 1;

  switch (vehicle) {
    case "bike": {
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

/**
 * Tính toán thông tin cho 1 chặng giữa 2 hoạt động.
 */
export function calculateLeg(
  from: Activity,
  to: Activity,
  vehicle: VehicleMode = "car"
): RouteSegment {
  const fromMissing = from.latitude == null || from.longitude == null;
  const toMissing = to.latitude == null || to.longitude == null;

  if (fromMissing || toMissing) {
    const missingNames: string[] = [];
    if (fromMissing) missingNames.push(`"${from.title}"`);
    if (toMissing) missingNames.push(`"${to.title}"`);

    return {
      from: from.title,
      to: to.title,
      fromCoords: { lat: from.latitude ?? null, lng: from.longitude ?? null },
      toCoords: { lat: to.latitude ?? null, lng: to.longitude ?? null },
      distanceKm: 0,
      crowFliesKm: 0,
      estimatedMinutes: 0,
      missingCoords: true,
      status: "missing_coords" as LegStatus,
      warning: `Thiếu toạ độ GPS của ${missingNames.join(" và ")} — chưa thể ước tính khoảng cách`,
      byVehicle: {
        car: { distanceKm: 0, estimatedMinutes: 0 },
        bike: { distanceKm: 0, estimatedMinutes: 0 },
      },
    };
  }

  const crowKm = haversineKm(from.latitude, from.longitude, to.latitude, to.longitude);

  if (crowKm < 0.03) {
    return {
      from: from.title,
      to: to.title,
      fromCoords: { lat: from.latitude ?? null, lng: from.longitude ?? null },
      toCoords: { lat: to.latitude ?? null, lng: to.longitude ?? null },
      distanceKm: 0,
      crowFliesKm: 0,
      estimatedMinutes: 1,
      missingCoords: false,
      status: "same_location" as LegStatus,
      byVehicle: {
        car: { distanceKm: 0, estimatedMinutes: 1 },
        bike: { distanceKm: 0, estimatedMinutes: 1 },
        walking: { distanceKm: 0, estimatedMinutes: 1 },
      },
    };
  }

  const roadKm = Math.round(crowKm * ROAD_CIRCUITY_FACTOR * 100) / 100;
  const carMins = estimateTravelMinutes(roadKm, "car");
  const bikeMins = estimateTravelMinutes(roadKm, "bike");
  const walkMins = roadKm <= 2 ? estimateTravelMinutes(roadKm, "walking") : undefined;

  const primaryMins = vehicle === "bike" ? bikeMins : carMins;

  return {
    from: from.title,
    to: to.title,
    fromCoords: { lat: from.latitude ?? null, lng: from.longitude ?? null },
    toCoords: { lat: to.latitude ?? null, lng: to.longitude ?? null },
    distanceKm: roadKm,
    crowFliesKm: Math.round(crowKm * 100) / 100,
    estimatedMinutes: primaryMins,
    missingCoords: false,
    status: "calculated" as LegStatus,
    byVehicle: {
      car: { distanceKm: roadKm, estimatedMinutes: carMins },
      bike: { distanceKm: roadKm, estimatedMinutes: bikeMins },
      ...(walkMins ? { walking: { distanceKm: roadKm, estimatedMinutes: walkMins } } : {}),
    },
  };
}

/**
 * Tính DayRouteInfo cho danh sách hoạt động trong 1 ngày.
 * Duyệt tất cả các cặp chặng liên tiếp, đánh dấu rõ ràng chặng thiếu tọa độ.
 */
export function calcDayRoute(
  items: Activity[],
  vehicle: VehicleMode = "car"
): DayRouteInfo {
  if (items.length < 2) {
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
  let totalKm = 0;
  let totalMinutes = 0;
  let carTotalMinutes = 0;
  let bikeTotalMinutes = 0;
  let missingCoordsLegs = 0;

  for (let i = 0; i < items.length - 1; i++) {
    const from = items[i];
    const to = items[i + 1];

    const seg = calculateLeg(from, to, vehicle);
    segments.push(seg);

    if (seg.missingCoords) {
      missingCoordsLegs++;
    } else {
      totalKm += seg.distanceKm;
      totalMinutes += seg.estimatedMinutes;
      carTotalMinutes += seg.byVehicle?.car.estimatedMinutes ?? seg.estimatedMinutes;
      bikeTotalMinutes += seg.byVehicle?.bike.estimatedMinutes ?? seg.estimatedMinutes;
    }
  }

  const totalLegs = items.length - 1;
  const validLegs = totalLegs - missingCoordsLegs;
  const hasMissingCoords = missingCoordsLegs > 0;
  const roundedKm = Math.round(totalKm * 100) / 100;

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

/**
 * Áp dụng recalc route cho một hoặc nhiều ngày trong danh sách.
 * Trả về mảng days mới với `route` đã được cập nhật.
 */
export function recalcRoutes(
  days: DayPlan[],
  targets?: number[],
  vehicle: VehicleMode = "car"
): DayPlan[] {
  return days.map((day) => {
    if (targets && !targets.includes(day.dayIndex)) return day;
    const newRoute = calcDayRoute(day.items, vehicle);
    return { ...day, route: newRoute };
  });
}
