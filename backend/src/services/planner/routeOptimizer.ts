/**
 * Route Optimizer — Distance-Aware Itinerary Enhancement
 *
 * Sử dụng lat/lng từ DB để:
 * 1. Tính khoảng cách Haversine giữa các điểm.
 * 2. Tối ưu thứ tự các activity cùng loại trong ngày để giảm quãng đường.
 * 3. Tính tổng estimated travel distance cho mỗi ngày.
 *
 * Bước này chạy SAU Repair Engine, KHÔNG thay đổi place assignment,
 * chỉ reorder các activity có thể hoán đổi được.
 */

import { FinalDay, FinalActivity } from "./types";

// ============================================================
// Haversine Distance (km)
// ============================================================

const EARTH_RADIUS_KM = 6371;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

/**
 * Tính khoảng cách giữa 2 điểm theo Haversine formula.
 * Trả về km. Nếu thiếu tọa độ → trả về 0.
 */
export function haversineKm(
  lat1: number | null,
  lng1: number | null,
  lat2: number | null,
  lng2: number | null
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
// Travel Distance Calculator
// ============================================================

export interface DayRouteInfo {
  totalDistanceKm: number;
  estimatedTravelMinutes: number;
  segments: Array<{
    from: string;
    to: string;
    distanceKm: number;
    estimatedMinutes: number;
  }>;
}

/**
 * Tính route info cho 1 ngày dựa trên thứ tự activities.
 * Giả định tốc độ di chuyển trung bình ~25 km/h (trong thành phố).
 */
function calculateDayRoute(activities: FinalActivity[]): DayRouteInfo {
  const AVG_SPEED_KMH = 25;
  const segments: DayRouteInfo["segments"] = [];
  let totalDistanceKm = 0;

  for (let i = 0; i < activities.length - 1; i++) {
    const from = activities[i];
    const to = activities[i + 1];
    const dist = haversineKm(
      from.place.latitude,
      from.place.longitude,
      to.place.latitude,
      to.place.longitude
    );
    const minutes = dist > 0 ? Math.round((dist / AVG_SPEED_KMH) * 60) : 0;
    segments.push({
      from: from.place.name,
      to: to.place.name,
      distanceKm: Math.round(dist * 100) / 100,
      estimatedMinutes: minutes,
    });
    totalDistanceKm += dist;
  }

  return {
    totalDistanceKm: Math.round(totalDistanceKm * 100) / 100,
    estimatedTravelMinutes: segments.reduce((s, seg) => s + seg.estimatedMinutes, 0),
    segments,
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
  ["morning_activity", "afternoon_activity"],  // cả 2 từ ATTRACTIONS
];

/**
 * Tính tổng khoảng cách của một chuỗi activities.
 */
function totalDistance(activities: FinalActivity[]): number {
  let total = 0;
  for (let i = 0; i < activities.length - 1; i++) {
    total += haversineKm(
      activities[i].place.latitude,
      activities[i].place.longitude,
      activities[i + 1].place.latitude,
      activities[i + 1].place.longitude
    );
  }
  return total;
}

/**
 * Thử hoán đổi các activity trong cùng swappable group để giảm tổng quãng đường.
 * Chỉ swap nếu kết quả tốt hơn (greedy).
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

          const before = totalDistance(result);

          // Swap
          [result[idxA], result[idxB]] = [result[idxB], result[idxA]];
          // Giữ nguyên time/slot metadata
          const tmpTime = result[idxA].time;
          const tmpSlot = result[idxA].slot;
          result[idxA] = { ...result[idxA], time: result[idxB].time, slot: result[idxB].slot };
          result[idxB] = { ...result[idxB], time: tmpTime, slot: tmpSlot };

          const after = totalDistance(result);

          if (after < before - 0.01) {
            // Swap cải thiện → giữ
            improved = true;
          } else {
            // Swap không cải thiện → hoàn tác
            const tmpTime2 = result[idxA].time;
            const tmpSlot2 = result[idxA].slot;
            result[idxA] = { ...result[idxA], time: result[idxB].time, slot: result[idxB].slot };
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
 * 2. Tính route info (distance, time, segments).
 */
export function optimizeRoute(days: FinalDay[]): OptimizedDay[] {
  return days.map((day) => {
    // Step 1: Optimize activity order
    const optimizedActivities = optimizeDayOrder(day.activities);

    // Step 2: Calculate route
    const route = calculateDayRoute(optimizedActivities);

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
 */
export function sortByProximity<T extends { latitude: number | null; longitude: number | null }>(
  candidates: T[],
  refLat: number | null,
  refLng: number | null
): T[] {
  if (refLat == null || refLng == null) return candidates;

  return [...candidates].sort((a, b) => {
    const distA = haversineKm(refLat, refLng, a.latitude, a.longitude);
    const distB = haversineKm(refLat, refLng, b.latitude, b.longitude);
    return distA - distB;
  });
}
