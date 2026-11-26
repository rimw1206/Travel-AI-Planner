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
  Place,
  ScheduleFeasibilityIssue,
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

// ============================================================
// Opening Hours & Schedule Feasibility Validator (Client-side)
// ============================================================

export function parseTimeToMinutes(timeStr?: string | null): number | null {
  if (!timeStr) return null;
  const cleaned = timeStr.trim().toLowerCase();
  // Nếu là dải giờ (VD: "07:30 - 08:30" hoặc "07:30 to 08:30"), lấy mốc giờ bắt đầu
  const firstPart = cleaned.split(/[-–—to]/)[0].trim();
  const m = firstPart.match(/^(\d{1,2})[:h](\d{2})?$/);
  if (!m) return null;
  const hours = parseInt(m[1], 10);
  const minutes = m[2] ? parseInt(m[2], 10) : 0;
  if (hours < 0 || hours > 24 || minutes < 0 || minutes >= 60) return null;
  return hours * 60 + minutes;
}

export function parseTimeInterval(timeStr?: string | null): { startMin: number; endMin: number } | null {
  if (!timeStr) return null;
  const cleaned = timeStr.trim().toLowerCase();
  const parts = cleaned.split(/[-–—to]/).map((p) => p.trim());
  const startMin = parseTimeToMinutes(parts[0]);
  if (startMin == null) return null;
  let endMin = parts.length > 1 ? parseTimeToMinutes(parts[1]) : null;
  if (endMin == null || endMin <= startMin) {
    endMin = startMin + 60;
  }
  return { startMin, endMin };
}

export function formatMinutesToTime(minutes: number): string {
  const norm = ((minutes % 1440) + 1440) % 1440;
  const h = Math.floor(norm / 60);
  const m = norm % 60;
  return `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}`;
}

export function parseOpeningHours(raw: any): { isOpenAllDay: boolean; intervals: Array<{ startMin: number; endMin: number }>; rawText: string } | null {
  if (!raw) return null;
  if (typeof raw === "object" && !Array.isArray(raw)) {
    if (raw.open && raw.close) {
      const startMin = parseTimeToMinutes(String(raw.open));
      const endMin = parseTimeToMinutes(String(raw.close));
      if (startMin != null && endMin != null) {
        const text = `${raw.open} - ${raw.close}`;
        if (endMin < startMin) {
          return {
            isOpenAllDay: false,
            intervals: [{ startMin, endMin: 1440 }, { startMin: 0, endMin }],
            rawText: text,
          };
        }
        return { isOpenAllDay: false, intervals: [{ startMin, endMin }], rawText: text };
      }
    }
  }

  const str = String(raw).trim();
  if (!str) return null;
  const lower = str.toLowerCase();
  if (
    lower.includes("mở cả ngày") ||
    lower.includes("mo ca ngay") ||
    lower.includes("24/24") ||
    lower.includes("24/7") ||
    lower.includes("cả ngày") ||
    lower.includes("luôn mở")
  ) {
    return { isOpenAllDay: true, intervals: [{ startMin: 0, endMin: 1440 }], rawText: str };
  }

  const rangeRegex = /(\d{1,2}[:h]\d{2}|\d{1,2})\s*[-–—to]\s*(\d{1,2}[:h]\d{2}|\d{1,2})/gi;
  const intervals: Array<{ startMin: number; endMin: number }> = [];
  let match: RegExpExecArray | null;

  while ((match = rangeRegex.exec(str)) !== null) {
    const startMin = parseTimeToMinutes(match[1]);
    const endMin = parseTimeToMinutes(match[2]);
    if (startMin != null && endMin != null) {
      if (endMin < startMin) {
        intervals.push({ startMin, endMin: 1440 });
        intervals.push({ startMin: 0, endMin });
      } else {
        intervals.push({ startMin, endMin });
      }
    }
  }

  if (intervals.length === 0) return null;
  return { isOpenAllDay: false, intervals, rawText: str };
}

export function isPlaceOpenAtTime(
  scheduledTime: string,
  openingHoursRaw: any
): { isOpen: boolean; openingHoursText?: string } {
  const parsed = parseOpeningHours(openingHoursRaw);
  if (!parsed) return { isOpen: true };
  if (parsed.isOpenAllDay) return { isOpen: true, openingHoursText: parsed.rawText };

  const scheduledMin = parseTimeToMinutes(scheduledTime);
  if (scheduledMin == null) return { isOpen: true, openingHoursText: parsed.rawText };

  const TOLERANCE_MINS = 15;
  const match = parsed.intervals.some(
    (int) => scheduledMin >= int.startMin - TOLERANCE_MINS && scheduledMin <= int.endMin + TOLERANCE_MINS
  );

  return { isOpen: match, openingHoursText: parsed.rawText };
}

export function getRecommendedDuration(act: Activity): number {
  if (act.type === "HOTEL" || Boolean(act.costIncludedInAccommodation)) {
    // 45 phút cho thủ tục nhận phòng / cất hành lý hoặc chuẩn bị nghỉ ngơi.
    // Không dùng 480 phút để tránh cộng dồn 8 tiếng làm xô lệch các hoạt động khác thành đêm muộn (00:30)
    return 45;
  }
  if (typeof act.avgDuration === "number" && act.avgDuration > 0) {
    return act.avgDuration;
  }
  switch (act.type) {
    case "RESTAURANT": return 60;
    case "ACTIVITY": return 90;
    case "ATTRACTION":
    default: return 75;
  }
}

export function validateDaySchedule(
  items: Activity[],
  segments?: RouteSegment[]
): Activity[] {
  return items.map((act, i) => {
    if (act.type === "HOTEL" || act.costIncludedInAccommodation) {
      return { ...act, scheduleIssue: undefined };
    }

    let scheduleIssue: Activity["scheduleIssue"] = undefined;
    const scheduledMin = parseTimeToMinutes(act.time);

    // 1. Giờ mở cửa
    if (act.openingHours && act.time) {
      const check = isPlaceOpenAtTime(act.time, act.openingHours);
      if (!check.isOpen) {
        scheduleIssue = {
          code: "CLOSED_HOURS",
          severity: "error",
          message: `Điểm đến "${act.title}" đóng cửa vào thời gian dự kiến ${act.time} (Giờ mở cửa: ${check.openingHoursText}).`,
          openingHours: check.openingHoursText,
          scheduledTime: act.time,
        };
      }
    }

    // 2. Thời lượng & Lịch trình quá dày
    if (!scheduleIssue && i < items.length - 1) {
      const nextAct = items[i + 1];
      if (nextAct.type !== "HOTEL") {
        const nextMin = parseTimeToMinutes(nextAct.time);
        if (scheduledMin != null && nextMin != null) {
          const timeSpan = nextMin - scheduledMin;
          if (timeSpan > 0) {
            const recDuration = getRecommendedDuration(act);
            const travelMin = segments?.[i]?.estimatedMinutes ?? 15;
            const allocatedVisitMin = timeSpan - travelMin;
            const estimatedArrival = scheduledMin + recDuration + travelMin;

            if (estimatedArrival > nextMin + 15) {
              const arriveStr = formatMinutesToTime(estimatedArrival);
              scheduleIssue = {
                code: "SCHEDULE_TOO_PACKED",
                severity: "warning",
                message: `Lịch trình quá dày: "${act.title}" (${act.time} + ${recDuration}p) + ~${travelMin}p di chuyển sẽ đến "${nextAct.title}" lúc ${arriveStr}, muộn hơn ${nextAct.time}.`,
                expectedDuration: recDuration,
                allocatedDuration: Math.max(0, allocatedVisitMin),
                scheduledTime: act.time,
              };
            } else if (allocatedVisitMin < recDuration * 0.6 && recDuration - allocatedVisitMin >= 20) {
              scheduleIssue = {
                code: "INSUFFICIENT_DURATION",
                severity: "warning",
                message: `Thời gian tại "${act.title}" dự kiến chỉ có ~${allocatedVisitMin}p (sau khi trừ di chuyển), không đủ so với khuyến nghị ${recDuration}p.`,
                expectedDuration: recDuration,
                allocatedDuration: allocatedVisitMin,
                scheduledTime: act.time,
              };
            }
          }
        }
      }
    }

    return { ...act, scheduleIssue };
  });
}

export function roundToStep(mins: number, stepMins = 15): number {
  return Math.round(mins / stepMins) * stepMins;
}

export function ceilToStep(mins: number, stepMins = 15): number {
  return Math.ceil(mins / stepMins) * stepMins;
}

export function isCafeOrSnack(title: string): boolean {
  const t = title.toLowerCase();
  return /cafe|cà phê|coffee|trà|tea|chè|ăn vặt|bánh|kem|sinh tố|nước ép|giải khát|dessert/i.test(t);
}

export function isBreakfastFood(title: string): boolean {
  const t = title.toLowerCase();
  return /sáng|bún|phở|bánh mì|xôi|breakfast|cháo|hủ tiếu|mì quảng/i.test(t);
}

export function isEveningVenue(title: string): boolean {
  const t = title.toLowerCase();
  return /chợ đêm|cầu rồng|phố đi bộ|du thuyền|night|pub|bar|hát|lounge|club|chill tối|ngắm đêm/i.test(t);
}

/**
 * Tự động tính toán lại mốc thời gian (time) cho danh sách hoạt động trong ngày
 * sau khi người dùng kéo thả (drag & drop), đổi thứ tự, hoặc chuyển ngày.
 *
 * Logic:
 * 1. Mốc giờ mở đầu ngày thực tế: 07:30 (bữa sáng) hoặc 08:00 - 08:30 (tham quan).
 * 2. Mỗi điểm tiếp theo = Giờ điểm trước + Thời lượng tham quan + Thời gian di chuyển thực tế.
 * 3. Tự động neo (snap) thông minh vào các khung giờ vàng:
 *    - Ăn trưa: 11:30 - 12:30 (nếu là nhà hàng vào buổi trưa)
 *    - Hoạt động chiều: sau 13:30 (tránh giờ trưa nắng gắt)
 *    - Ăn tối: 18:00 - 19:30 (nếu là nhà hàng vào buổi tối)
 *    - Hoạt động tối (chợ đêm, dạo phố, ngắm cầu): sau 19:30 - 20:00
 *    - Về khách sạn: ~21:30 - 22:00
 * 4. Làm tròn mốc giờ đẹp mắt theo bước 15 phút.
 * 5. Đảm bảo tính tăng dần đơn điệu không bao giờ bị đảo ngược thời gian.
 */
export function recalculateActivityTimes(
  items: Activity[],
  vehicle: VehicleMode = "car"
): Activity[] {
  if (!items || items.length === 0) return [];
  const total = items.length;

  if (total === 1) {
    const act = items[0];
    const parsed = parseTimeToMinutes(act.time);
    if (parsed != null && parsed >= 360 && parsed <= 1320) {
      return [act];
    }
    const defaultStart = act.type === "RESTAURANT" ? 450 : 480;
    const dur = getRecommendedDuration(act);
    const hasRange = Boolean(act.time && act.time.includes("-"));
    const newTime = hasRange
      ? `${formatMinutesToTime(defaultStart)} - ${formatMinutesToTime(defaultStart + dur)}`
      : formatMinutesToTime(defaultStart);
    return [{ ...act, time: newTime }];
  }

  // 1. Xác định giờ bắt đầu cho item đầu tiên (vị trí 0)
  const firstAct = items[0];
  const firstParsed = parseTimeToMinutes(firstAct.time);
  let curStart = 450; // mặc định 07:30

  const isFirstBreakfast =
    firstAct.type === "RESTAURANT" && (isBreakfastFood(firstAct.title) || isCafeOrSnack(firstAct.title));

  if (firstParsed != null && firstParsed >= 330 && firstParsed <= 570) {
    curStart = roundToStep(firstParsed, 15);
  } else {
    curStart = isFirstBreakfast ? 450 : 480;
  }

  const result: Activity[] = [];

  for (let i = 0; i < total; i++) {
    const act = items[i];
    const duration = getRecommendedDuration(act);

    if (i === 0) {
      const hasRange = Boolean(act.time && act.time.includes("-"));
      const newTime = hasRange
        ? `${formatMinutesToTime(curStart)} - ${formatMinutesToTime(curStart + duration)}`
        : formatMinutesToTime(curStart);
      result.push({ ...act, time: newTime });
      continue;
    }

    const prevAct = result[i - 1];
    const prevStart = parseTimeToMinutes(prevAct.time) ?? curStart;
    const prevDuration = getRecommendedDuration(prevAct);

    const leg = calculateLeg(prevAct, act, vehicle);
    const rawTravel =
      leg.missingCoords || leg.estimatedMinutes <= 1
        ? 15
        : leg.estimatedMinutes;
    // Thời gian di chuyển dư dả: Thời gian di chuyển trên đường + 10 phút đệm gửi xe / mua vé / thong thả (tối thiểu 15p)
    const travelMins = Math.max(15, rawTravel + 10);

    let targetStart = prevStart + prevDuration + travelMins;
    targetStart = ceilToStep(targetStart, 15);

    const titleLower = (act.title || "").toLowerCase();
    const isRestaurant = act.type === "RESTAURANT";
    const isHotel = act.type === "HOTEL" || Boolean(act.costIncludedInAccommodation);
    const isEvening = isEveningVenue(titleLower);
    const isCafe = isCafeOrSnack(titleLower);

    if (isHotel && i === total - 1) {
      targetStart = Math.max(targetStart, 1320); // 22:00 nghỉ đêm
    } else if (isHotel) {
      // Khách sạn xếp ở giữa ngày:
      // 1) Khung giờ trưa (11:00 - 14:30) -> Check-in / Nhận phòng / Cất hành lý / Nghỉ trưa
      if (targetStart >= 660 && targetStart <= 870) {
        targetStart = Math.max(targetStart, 750); // 12:30 chuẩn giờ check-in
      } else if (targetStart >= 960 && targetStart <= 1110) {
        // 2) Khung giờ chiều muộn (16:00 - 18:30) -> Về khách sạn tắm rửa / thay đồ / nghỉ ngơi trước ăn tối
        targetStart = Math.max(targetStart, 1020); // 17:00
      }
    } else if (isEvening && targetStart >= 960) {
      targetStart = Math.max(targetStart, 1170); // 19:30
    } else if (isRestaurant) {
      if (isCafe) {
        targetStart = ceilToStep(targetStart, 15);
      } else if (targetStart >= 630 && targetStart <= 810) {
        if (targetStart < 705) {
          targetStart = 705; // 11:45
        }
      } else if (targetStart > 810 && targetStart <= 1230) {
        if (targetStart < 1080) {
          targetStart = 1080; // 18:00
        }
      }
    } else {
      const prevIsLunch =
        prevAct.type === "RESTAURANT" && prevStart >= 660 && prevStart <= 780;
      if (prevIsLunch && targetStart < 810) {
        targetStart = 810; // 13:30
      }
    }

    const minGap = Math.min(prevDuration, 30) + Math.min(travelMins, 15);
    targetStart = Math.max(targetStart, prevStart + minGap);
    targetStart = ceilToStep(targetStart, 15);
    targetStart = Math.min(targetStart, 1410);

    const hasRange = Boolean(act.time && act.time.includes("-"));
    const endMin = Math.min(targetStart + duration, 1439);
    const newTime = hasRange
      ? `${formatMinutesToTime(targetStart)} - ${formatMinutesToTime(endMin)}`
      : formatMinutesToTime(targetStart);

    result.push({ ...act, time: newTime });
    curStart = targetStart;
  }

  return result;
}

export function recalcRoutes(
  days: DayPlan[],
  targets?: number[],
  vehicle: VehicleMode = "car",
  recalcTimes: boolean = false
): DayPlan[] {
  return days.map((day) => {
    if (targets && !targets.includes(day.dayIndex)) return day;
    const items = recalcTimes ? recalculateActivityTimes(day.items, vehicle) : day.items;
    const newRoute = calcDayRoute(items, vehicle);
    const validatedItems = validateDaySchedule(items, newRoute.segments);
    return { ...day, items: validatedItems, route: newRoute };
  });
}

/** Chuẩn hóa tên địa điểm để so khớp không phân biệt hoa thường, dấu và khoảng trắng. */
export function normalizePlaceName(name: string): string {
  return (name ?? "")
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/đ/g, "d")
    .replace(/\s+/g, "")
    .replace(/[^a-z0-9]/g, "")
    .trim();
}

/**
 * Lấy URL chuyển hướng tới trang khám phá của địa điểm (/discover/[slug] hoặc /discover?search=...).
 * 1. Nếu có placeId và tìm thấy trong danh sách địa điểm CSDL -> /discover/[slug hoặc id]
 * 2. Nếu không có placeId nhưng khớp tên với địa điểm có sẵn trong CSDL -> /discover/[slug hoặc id]
 * 3. Fallback: chuyển tới trang /discover kèm bộ lọc tìm kiếm theo tên và thành phố
 */
export function getPlaceDiscoverUrl(
  act: { placeId?: string | null; title: string },
  places?: Array<{ id?: string; name: string; slug?: string | null }>,
  city?: string
): string {
  // 1. Kiểm tra theo placeId từ DB
  if (act.placeId) {
    const foundById = places?.find((p) => p.id === act.placeId);
    const identifier = foundById?.slug || foundById?.id || act.placeId;
    return `/discover/${encodeURIComponent(identifier)}`;
  }

  // 2. Khớp theo tên với danh sách địa điểm trong DB
  if (places && act.title) {
    const normTitle = normalizePlaceName(act.title);
    if (normTitle) {
      const foundByName = places.find((p) => {
        const normP = normalizePlaceName(p.name);
        return (
          normP === normTitle ||
          (normTitle.length >= 6 &&
            normP.length >= 6 &&
            (normP.includes(normTitle) || normTitle.includes(normP)))
        );
      });
      const identifier = foundByName?.slug || foundByName?.id;
      if (identifier) {
        return `/discover/${encodeURIComponent(identifier)}`;
      }
    }
  }

  // 3. Fallback: tìm kiếm trên trang /discover theo tên và thành phố
  const params = new URLSearchParams();
  if (act.title) params.set("search", act.title.trim());
  if (city) params.set("city", city.trim());
  return `/discover?${params.toString()}`;
}

/**
 * Đánh giá tính hợp lý của lịch trình khi người dùng kéo thả (drag & drop)
 * hoặc đổi thứ tự các hoạt động trong cùng 1 ngày (intra-day).
 *
 * Kiểm tra các tiêu chí:
 * 1. Quãng đường di chuyển tăng vọt / lộ trình đi vòng vèo hoặc ngược hướng.
 * 2. Xuất hiện chặng di chuyển cá biệt quá xa (> 18 - 20 km).
 * 3. Thời gian di chuyển trên đường tăng đột biến.
 * 4. Xung đột giờ mở cửa (địa điểm đóng cửa vào giờ mới).
 * 5. Lịch trình quá dày / Không đủ thời gian tham quan (SCHEDULE_TOO_PACKED, INSUFFICIENT_DURATION).
 * 6. Khung giờ không phù hợp ngữ cảnh (ăn sáng/cà phê vào tối muộn, hoạt động đêm vào ban ngày).
 * 7. Vị trí nơi lưu trú (khách sạn) bị xếp lộn xộn giữa các điểm tham quan.
 * 8. Lịch trình kết thúc quá muộn (sau 22:30).
 */
export function evaluateIntraDayMove({
  day,
  fromIndex,
  toIndex,
  timedItems,
  oldRoute,
  newRoute,
}: {
  day: DayPlan;
  fromIndex: number;
  toIndex: number;
  timedItems: Activity[];
  oldRoute?: DayRouteInfo;
  newRoute: DayRouteInfo;
}): ScheduleFeasibilityIssue[] {
  const issues: ScheduleFeasibilityIssue[] = [];
  const movedItem = day.items?.[fromIndex];
  if (!movedItem) return issues;

  // 1. Quãng đường & Thời gian di chuyển
  const oldKm = oldRoute?.totalDistanceKm ?? 0;
  const newKm = newRoute.totalDistanceKm;
  const diffKm = Math.round((newKm - oldKm) * 10) / 10;
  const pctIncrease = oldKm > 0 ? (diffKm / oldKm) * 100 : 0;

  const oldTravelMins = oldRoute?.estimatedTravelMinutes ?? 0;
  const newTravelMins = newRoute.estimatedTravelMinutes;
  const diffMins = newTravelMins - oldTravelMins;

  if (oldKm > 0 && newKm > 0) {
    if (diffKm >= 4.0 && pctIncrease >= 40) {
      issues.push({
        type: "distance",
        severity: "warning",
        title: "Quãng đường di chuyển tăng đáng kể",
        message: `Tổng quãng đường trong ngày tăng từ ${oldKm} km lên ${newKm} km (+${diffKm} km, tăng ${Math.round(pctIncrease)}%). Lộ trình mới có dấu hiệu bị đi vòng vèo hoặc ngược hướng di chuyển.`,
      });
    } else if (diffKm >= 8.0) {
      issues.push({
        type: "distance",
        severity: "warning",
        title: `Quãng đường di chuyển tăng thêm +${diffKm} km`,
        message: `Tổng quãng đường tăng từ ${oldKm} km lên ${newKm} km. Thứ tự mới khiến du khách phải di chuyển xa hơn đáng kể.`,
      });
    }
  }

  // 2. Chặng di chuyển cá biệt quá xa
  // CHÚ Ý: Nếu tổng quãng đường hoặc thời gian di chuyển trong ngày GIẢM XUỐNG hoặc không tăng,
  // thì việc sắp xếp lại là thao tác tối ưu hóa, KHÔNG được coi là bất thường (tránh cảnh báo sai).
  const maxOldLegKm = (oldRoute?.segments || []).reduce(
    (max, s) => (!s.missingCoords && s.distanceKm > max ? s.distanceKm : max),
    0
  );

  // Chỉ xem xét cảnh báo chặng xa nếu quãng đường TĂNG (diffKm >= 3.0) hoặc thời gian TĂNG (diffMins >= 15)
  if (diffKm >= 3.0 || diffMins >= 15) {
    if (newRoute.segments && newRoute.segments.length > 0) {
      for (const seg of newRoute.segments) {
        // Chặng mới phải từ 20km trở lên VÀ phải dài hơn rõ rệt chặng dài nhất vốn có của lộ trình cũ (+5km)
        if (!seg.missingCoords && seg.distanceKm >= 20 && seg.distanceKm > maxOldLegKm + 5) {
          // Bỏ qua nếu 2 điểm này đã từng nối với nhau ở lộ trình cũ (kể cả đi theo chiều ngược lại)
          const existedBefore = oldRoute?.segments?.some(
            (s) =>
              !s.missingCoords &&
              ((s.from === seg.from && s.to === seg.to) ||
                (s.from === seg.to && s.to === seg.from))
          );
          if (!existedBefore) {
            issues.push({
              type: "long_leg",
              severity: "warning",
              title: "Chặng di chuyển xa bất thường",
              message: `Chặng giữa "${seg.from}" và "${seg.to}" dài ~${seg.distanceKm} km (~${seg.estimatedMinutes} phút di chuyển), làm phát sinh đoạn đường xa bất thường so với trước.`,
            });
            break;
          }
        }
      }
    }
  }

  // 3. Thời gian di chuyển trên đường tăng đột biến
  if (oldTravelMins > 0 && diffMins >= 25) {
    issues.push({
      type: "travel_time",
      severity: "warning",
      title: `Thời gian trên đường tăng thêm ~${diffMins} phút`,
      message: `Thời gian di chuyển ước tính tăng từ ~${oldTravelMins} phút lên ~${newTravelMins} phút, làm giảm bớt thời gian nghỉ ngơi và tham quan thực tế.`,
    });
  }

  // 4. Giờ mở cửa, lịch trình quá dày, thời lượng tham quan qua validateDaySchedule
  // Lưu ý: Chỉ cảnh báo các vấn đề MỚI phát sinh từ thao tác di chuyển này, tránh lặp lại lỗi cũ đã có từ trước trên các mục không liên quan.
  const validated = validateDaySchedule(timedItems, newRoute.segments);
  const oldValidated = validateDaySchedule(day.items || [], oldRoute?.segments);
  const oldIssuesSet = new Set(
    oldValidated
      .filter((a) => a.scheduleIssue != null)
      .map((a) => `${a.title}_${a.scheduleIssue?.code}`)
  );

  for (const act of validated) {
    if (act.scheduleIssue) {
      const isPreExisting =
        act.title !== movedItem.title &&
        oldIssuesSet.has(`${act.title}_${act.scheduleIssue.code}`);
      if (isPreExisting) continue;

      if (act.scheduleIssue.code === "CLOSED_HOURS") {
        issues.push({
          type: "opening_hours",
          severity: "error",
          title: `"${act.title}" đóng cửa vào khung giờ này`,
          message: act.scheduleIssue.message,
        });
      } else if (act.scheduleIssue.code === "SCHEDULE_TOO_PACKED") {
        issues.push({
          type: "schedule_packed",
          severity: "warning",
          title: `Lịch trình quá dày tại "${act.title}"`,
          message: act.scheduleIssue.message,
        });
      } else if (act.scheduleIssue.code === "INSUFFICIENT_DURATION") {
        issues.push({
          type: "insufficient_duration",
          severity: "warning",
          title: `Thời gian tham quan tại "${act.title}" không đủ`,
          message: act.scheduleIssue.message,
        });
      }
    }
  }

  // 5. Khung giờ không phù hợp ngữ cảnh (context mismatch)
  timedItems.forEach((act, idx) => {
    const startMin = parseTimeToMinutes(act.time);
    if (startMin == null) return;

    // A. Món điểm tâm / cà phê sáng bị xếp vào buổi chiều/tối (> 14:00)
    if (isBreakfastFood(act.title) && startMin >= 840) {
      const oldAct = (day.items || []).find((a) => a.title === act.title);
      const oldStart = oldAct ? parseTimeToMinutes(oldAct.time) : null;
      const isNewMismatch = act.title === movedItem.title || oldStart == null || oldStart < 840;
      if (isNewMismatch) {
        issues.push({
          type: "context_mismatch",
          severity: "warning",
          title: `Món điểm tâm "${act.title}" xếp vào buổi chiều/tối`,
          message: `Món ăn sáng / điểm tâm "${act.title}" đang được xếp vào lúc ${act.time}. Khung giờ này các quán sáng thường đã đóng cửa hoặc không phù hợp thói quen ẩm thực.`,
        });
      }
    }

    // B. Hoạt động tối (chợ đêm, phố đi bộ tối, ngắm cầu rồng, bar, pub) xếp trước 16:30
    if (isEveningVenue(act.title) && startMin < 990) {
      const oldAct = (day.items || []).find((a) => a.title === act.title);
      const oldStart = oldAct ? parseTimeToMinutes(oldAct.time) : null;
      const isNewMismatch = act.title === movedItem.title || oldStart == null || oldStart >= 990;
      if (isNewMismatch) {
        issues.push({
          type: "context_mismatch",
          severity: "warning",
          title: `Hoạt động buổi tối "${act.title}" xếp vào ban ngày`,
          message: `Địa điểm hoạt động về đêm "${act.title}" đang được xếp vào lúc ${act.time}. Địa điểm này thường chỉ nhộn nhịp hoặc mở cửa từ chiều tối.`,
        });
      }
    }

    // C. Khách sạn (HOTEL) bị xếp ở giữa các hoạt động tham quan:
    // CHỈ cảnh báo khi:
    // 1) Thao tác này liên quan trực tiếp đến việc di chuyển khách sạn (movedItem là khách sạn)
    // 2) VÀ khách sạn không nằm trong khung giờ nhận phòng / cất đồ trưa (11:30 - 14:30)
    //    hoặc nghỉ ngơi tắm rửa trước ăn tối (16:30 - 18:30)
    if (act.type === "HOTEL" && timedItems.length > 2 && idx > 0 && idx < timedItems.length - 1) {
      const isCheckInHours = startMin >= 690 && startMin <= 870; // 11:30 - 14:30
      const isPreDinnerRest = startMin >= 990 && startMin <= 1110; // 16:30 - 18:30
      const isHotelInvolved =
        movedItem.type === "HOTEL" || Boolean(movedItem.costIncludedInAccommodation);
      if (!isCheckInHours && !isPreDinnerRest && isHotelInvolved) {
        issues.push({
          type: "hotel_placement",
          severity: "warning",
          title: "Vị trí nơi lưu trú chưa hợp lý",
          message: `Khách sạn / nơi lưu trú "${act.title}" đang được xếp ở giữa các điểm tham quan (${act.time}) thay vì ở khung giờ nhận phòng (11:30 - 14:30), nghỉ trước ăn tối (16:30 - 18:30) hoặc cuối ngày (21:30 - 22:00).`,
        });
      }
    }
  });

  // 6. Lịch trình kết thúc quá muộn (> 22:30)
  // Chỉ cảnh báo nếu hoạt động cuối kết thúc muộn hơn ít nhất 15 phút do thao tác di chuyển này gây ra
  const lastNonHotel = [...timedItems].reverse().find((a) => a.type !== "HOTEL");
  if (lastNonHotel) {
    const startMin = parseTimeToMinutes(lastNonHotel.time);
    const dur = getRecommendedDuration(lastNonHotel);
    if (startMin != null && startMin + dur > 1350) {
      const finishTime = formatMinutesToTime(startMin + dur);
      const oldLast = [...(day.items || [])].reverse().find((a) => a.type !== "HOTEL");
      const oldEnd = oldLast ? (parseTimeToMinutes(oldLast.time) ?? 0) + getRecommendedDuration(oldLast) : 0;
      if (startMin + dur > Math.max(1350, oldEnd + 15)) {
        issues.push({
          type: "context_mismatch",
          severity: "warning",
          title: `Lịch trình kết thúc quá muộn (${finishTime})`,
          message: `Hoạt động cuối "${lastNonHotel.title}" dự kiến kết thúc lúc ${finishTime} (sau 22:30), có thể gây mệt mỏi cho ngày tiếp theo.`,
        });
      }
    }
  }

  return issues;
}

/**
 * Đánh giá tính hợp lý khi người dùng kéo một hoạt động từ ngày này sang ngày khác (cross-day).
 */
export function evaluateCrossDayMove({
  fromDay,
  toDay,
  fromIndex,
  toIndex,
  timedSourceItems,
  timedTargetItems,
  oldFromRoute,
  oldToRoute,
  newFromRoute,
  newToRoute,
  places,
}: {
  fromDay: DayPlan;
  toDay: DayPlan;
  fromIndex: number;
  toIndex: number;
  timedSourceItems: Activity[];
  timedTargetItems: Activity[];
  oldFromRoute?: DayRouteInfo;
  oldToRoute?: DayRouteInfo;
  newFromRoute: DayRouteInfo;
  newToRoute: DayRouteInfo;
  places?: Place[];
}): ScheduleFeasibilityIssue[] {
  const issues: ScheduleFeasibilityIssue[] = [];
  const movedItem = fromDay.items?.[fromIndex];
  if (!movedItem) return issues;

  // 1. Kiểm tra ngày đích quá tải
  if (timedTargetItems.length >= 7) {
    issues.push({
      type: "day_overload",
      severity: "warning",
      title: `Ngày ${toDay.dayIndex} có thể bị quá tải (${timedTargetItems.length} hoạt động)`,
      message: `Thêm "${movedItem.title}" khiến Ngày ${toDay.dayIndex} có ${timedTargetItems.length} hoạt động, lịch trình quá dày đặc và dễ gây mệt mỏi.`,
    });
  }

  // 2. Kiểm tra ngày nguồn bị trống hoặc quá ít hoạt động
  if (timedSourceItems.length === 0) {
    issues.push({
      type: "day_underload",
      severity: "warning",
      title: `Ngày ${fromDay.dayIndex} sẽ không còn hoạt động nào`,
      message: `Chuyển hoạt động này sẽ khiến Ngày ${fromDay.dayIndex} hoàn toàn trống lịch trình.`,
    });
  } else if (timedSourceItems.length === 1 && (fromDay.items?.length ?? 0) >= 3) {
    issues.push({
      type: "day_underload",
      severity: "warning",
      title: `Ngày ${fromDay.dayIndex} chỉ còn 1 hoạt động`,
      message: `Ngày ${fromDay.dayIndex} chỉ còn duy nhất "${timedSourceItems[0].title}", làm mất cân bằng thời lượng giữa các ngày.`,
    });
  }

  // 3. Kiểm tra trùng lặp ở ngày đích
  if (movedItem.type !== "HOTEL") {
    const movedNorm = normalizePlaceName(movedItem.title);
    const hasDuplicate = toDay.items?.some((act) => {
      if (act.type === "HOTEL") return false;
      if (movedItem.placeId && act.placeId && movedItem.placeId === act.placeId) return true;
      const actNorm = normalizePlaceName(act.title);
      return (
        movedNorm &&
        actNorm &&
        (movedNorm === actNorm ||
          (movedNorm.length >= 6 &&
            actNorm.length >= 6 &&
            (movedNorm.includes(actNorm) || actNorm.includes(movedNorm))))
      );
    });
    if (hasDuplicate) {
      issues.push({
        type: "duplicate",
        severity: "warning",
        title: `Địa điểm đã có trong Ngày ${toDay.dayIndex}`,
        message: `Địa điểm "${movedItem.title}" đã xuất hiện trong lịch trình Ngày ${toDay.dayIndex}, gây trùng lặp điểm đến.`,
      });
    }
  }

  // 4. Kiểm tra quãng đường & thời gian ngày đích
  const oldToKm = oldToRoute?.totalDistanceKm ?? 0;
  const newToKm = newToRoute.totalDistanceKm;
  const diffKm = Math.round((newToKm - oldToKm) * 10) / 10;
  const pctIncrease = oldToKm > 0 ? (diffKm / oldToKm) * 100 : 0;

  const oldTravelMins = oldToRoute?.estimatedTravelMinutes ?? 0;
  const newTravelMins = newToRoute.estimatedTravelMinutes;
  const diffMins = newTravelMins - oldTravelMins;

  if (oldToKm > 0 && newToKm > 0) {
    if (diffKm >= 5.0 && pctIncrease >= 40) {
      issues.push({
        type: "distance",
        severity: "warning",
        title: `Quãng đường Ngày ${toDay.dayIndex} tăng đáng kể`,
        message: `Quãng đường Ngày ${toDay.dayIndex} tăng từ ${oldToKm} km lên ${newToKm} km (+${diffKm} km, tăng ${Math.round(pctIncrease)}%).`,
      });
    } else if (diffKm >= 10.0) {
      issues.push({
        type: "distance",
        severity: "warning",
        title: `Quãng đường Ngày ${toDay.dayIndex} tăng thêm +${diffKm} km`,
        message: `Tổng quãng đường Ngày ${toDay.dayIndex} tăng từ ${oldToKm} km lên ${newToKm} km. Thứ tự mới khiến việc di chuyển tốn nhiều thời gian hơn.`,
      });
    }
  }

  // 5. Kiểm tra chặng di chuyển cá biệt quá xa ở ngày đích
  // Tương tự, chỉ cảnh báo nếu quãng đường ngày đích thực sự tăng đáng kể (diffKm >= 4.0)
  const maxOldToLegKm = (oldToRoute?.segments || []).reduce(
    (max, s) => (!s.missingCoords && s.distanceKm > max ? s.distanceKm : max),
    0
  );

  if (diffKm >= 4.0 && newToRoute.segments && newToRoute.segments.length > 0) {
    for (const seg of newToRoute.segments) {
      if (!seg.missingCoords && seg.distanceKm >= 20 && seg.distanceKm > maxOldToLegKm + 5) {
        const existedBefore = oldToRoute?.segments?.some(
          (s) =>
            !s.missingCoords &&
            ((s.from === seg.from && s.to === seg.to) ||
              (s.from === seg.to && s.to === seg.from))
        );
        if (!existedBefore) {
          issues.push({
            type: "long_leg",
            severity: "warning",
            title: `Chặng di chuyển xa bất thường ở Ngày ${toDay.dayIndex}`,
            message: `Chặng giữa "${seg.from}" và "${seg.to}" dài ~${seg.distanceKm} km (~${seg.estimatedMinutes} phút di chuyển), làm phát sinh đoạn đường xa bất thường so với trước.`,
          });
          break;
        }
      }
    }
  }

  // 6. Kiểm tra thời gian di chuyển ngày đích tăng đột biến
  if (oldTravelMins > 0 && diffMins >= 30) {
    issues.push({
      type: "travel_time",
      severity: "warning",
      title: `Thời gian di chuyển Ngày ${toDay.dayIndex} tăng thêm ~${diffMins} phút`,
      message: `Thời gian di chuyển tăng từ ~${oldTravelMins}p lên ~${newTravelMins}p.`,
    });
  }

  // 7. Giờ mở cửa & Lịch trình quá dày ở ngày đích
  const validatedTarget = validateDaySchedule(timedTargetItems, newToRoute.segments);
  for (const act of validatedTarget) {
    if (act.scheduleIssue) {
      if (act.scheduleIssue.code === "CLOSED_HOURS") {
        issues.push({
          type: "opening_hours",
          severity: "error",
          title: `"${act.title}" đóng cửa vào khung giờ này (Ngày ${toDay.dayIndex})`,
          message: act.scheduleIssue.message,
        });
      } else if (act.scheduleIssue.code === "SCHEDULE_TOO_PACKED") {
        issues.push({
          type: "schedule_packed",
          severity: "warning",
          title: `Lịch trình Ngày ${toDay.dayIndex} quá dày tại "${act.title}"`,
          message: act.scheduleIssue.message,
        });
      } else if (act.scheduleIssue.code === "INSUFFICIENT_DURATION") {
        issues.push({
          type: "insufficient_duration",
          severity: "warning",
          title: `Thời gian tại "${act.title}" không đủ`,
          message: act.scheduleIssue.message,
        });
      }
    }
  }

  // 8. Khung giờ không phù hợp ngữ cảnh ở ngày đích
  timedTargetItems.forEach((act, idx) => {
    const startMin = parseTimeToMinutes(act.time);
    if (startMin == null) return;

    if (isBreakfastFood(act.title) && startMin >= 840) {
      issues.push({
        type: "context_mismatch",
        severity: "warning",
        title: `Món điểm tâm "${act.title}" xếp vào buổi chiều/tối`,
        message: `Món ăn sáng / điểm tâm "${act.title}" đang được xếp vào lúc ${act.time}. Khung giờ này các quán sáng thường đã đóng cửa.`,
      });
    }

    if (isEveningVenue(act.title) && startMin < 990) {
      issues.push({
        type: "context_mismatch",
        severity: "warning",
        title: `Hoạt động tối "${act.title}" xếp vào ban ngày`,
        message: `Địa điểm hoạt động về đêm "${act.title}" đang được xếp vào lúc ${act.time}.`,
      });
    }

    if (act.type === "HOTEL" && timedTargetItems.length > 2 && idx > 0 && idx < timedTargetItems.length - 1) {
      issues.push({
        type: "hotel_placement",
        severity: "warning",
        title: "Vị trí nơi lưu trú chưa hợp lý",
        message: `Khách sạn / nơi lưu trú "${act.title}" đang được xếp ở giữa các điểm tham quan thay vì ở đầu hoặc cuối ngày.`,
      });
    }
  });

  // 9. Lịch trình kết thúc quá muộn ở ngày đích
  const lastNonHotel = [...timedTargetItems].reverse().find((a) => a.type !== "HOTEL");
  if (lastNonHotel) {
    const startMin = parseTimeToMinutes(lastNonHotel.time);
    const dur = getRecommendedDuration(lastNonHotel);
    if (startMin != null && startMin + dur > 1350) {
      const finishTime = formatMinutesToTime(startMin + dur);
      issues.push({
        type: "context_mismatch",
        severity: "warning",
        title: `Lịch trình Ngày ${toDay.dayIndex} kết thúc quá muộn (${finishTime})`,
        message: `Hoạt động "${lastNonHotel.title}" dự kiến kết thúc lúc ${finishTime} (sau 22:30).`,
      });
    }
  }

  return issues;
}
