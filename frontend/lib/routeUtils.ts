/**
 * Route Utils — Tính toán thông tin tuyến đường phía frontend.
 *
 * Dùng công thức Haversine để tính khoảng cách giữa các điểm trong lịch trình
 * sau mỗi lần người dùng kéo thả reorder (intra-day hoặc cross-day).
 *
 * Không cần gọi API backend — tính toán hoàn toàn offline, kết quả tức thì.
 * Tốc độ trung bình giả định: 25 km/h (nội thành).
 */

import type { Activity, DayPlan, DayRouteInfo } from "./types";

const EARTH_RADIUS_KM = 6371;
const AVG_SPEED_KMH = 25;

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
 * Tính DayRouteInfo cho một danh sách hoạt động.
 * Chỉ tính các hoạt động có toạ độ (latitude, longitude).
 */
export function calcDayRoute(items: Activity[]): DayRouteInfo {
  const withCoords = items.filter(
    (it) => it.latitude != null && it.longitude != null
  );

  if (withCoords.length < 2) {
    return { totalDistanceKm: 0, estimatedTravelMinutes: 0, segments: [] };
  }

  const segments: DayRouteInfo["segments"] = [];
  let totalKm = 0;

  for (let i = 0; i < withCoords.length - 1; i++) {
    const from = withCoords[i];
    const to = withCoords[i + 1];
    const dist = haversineKm(from.latitude, from.longitude, to.latitude, to.longitude);
    const mins = dist > 0 ? Math.round((dist / AVG_SPEED_KMH) * 60) : 0;
    segments!.push({
      from: from.title,
      to: to.title,
      distanceKm: Math.round(dist * 100) / 100,
      estimatedMinutes: mins,
    });
    totalKm += dist;
  }

  return {
    totalDistanceKm: Math.round(totalKm * 100) / 100,
    estimatedTravelMinutes: segments!.reduce((s, seg) => s + seg.estimatedMinutes, 0),
    segments,
  };
}

/**
 * Áp dụng recalc route cho một hoặc nhiều ngày trong danh sách.
 * Trả về mảng days mới với `route` đã được cập nhật.
 *
 * @param days    Danh sách ngày hiện tại
 * @param targets dayIndex (1-based) của các ngày cần recalc; nếu undefined → recalc tất cả
 */
export function recalcRoutes(days: DayPlan[], targets?: number[]): DayPlan[] {
  return days.map((day) => {
    if (targets && !targets.includes(day.dayIndex)) return day;
    const newRoute = calcDayRoute(day.items);
    // Chỉ update nếu thực sự có dữ liệu tọa độ (không ghi đè route VietMap bằng route rỗng)
    const hasCoords = day.items.some((it) => it.latitude != null && it.longitude != null);
    if (!hasCoords) return day;
    return { ...day, route: newRoute };
  });
}
