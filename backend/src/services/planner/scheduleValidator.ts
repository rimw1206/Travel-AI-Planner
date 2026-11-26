/**
 * Schedule & Temporal Feasibility Validator
 *
 * Kiểm định tính khả thi thời gian của lịch trình:
 * 1. Giờ mở cửa (Opening Hours): phát hiện điểm đến đóng cửa vào thời gian dự kiến.
 * 2. Thời lượng tham quan (Average Duration): phát hiện thời gian phân bổ không đủ so với avgDuration.
 * 3. Lịch trình quá dày (Schedule Too Packed / Overlap): phát hiện xung đột thời gian (thăm quan + di chuyển vượt quá giờ bắt đầu điểm tiếp theo).
 */

import {
  FinalDay,
  FinalActivity,
  ActivityScheduleIssue,
  VehicleMode,
} from "./types";
import { calculateLegInfo } from "./routeOptimizer";
import { inferPlaceFeatures } from "./poiEnricher";

// ============================================================
// Time Parsing & Helpers
// ============================================================

/**
 * Chuyển đổi chuỗi giờ "HH:mm" hoặc "H:mm" hoặc "Hh" sang số phút tính từ 00:00.
 * Ví dụ: "07:30" -> 450, "14:00" -> 840, "22:15" -> 1335.
 */
export function parseTimeToMinutes(timeStr?: string | null): number | null {
  if (!timeStr) return null;
  const cleaned = timeStr.trim().toLowerCase();
  // Nếu là dải giờ (VD: "07:30 - 08:30" hoặc "07:30 to 08:30"), lấy mốc giờ bắt đầu
  const firstPart = cleaned.split(/\s*(?:[-–—]|\bto\b)\s*/)[0].trim();
  const m = firstPart.match(/^(\d{1,2})[:h](\d{2})?$/);
  if (!m) return null;

  const hours = parseInt(m[1], 10);
  const minutes = m[2] ? parseInt(m[2], 10) : 0;

  if (hours < 0 || hours > 24 || minutes < 0 || minutes >= 60) return null;
  return hours * 60 + minutes;
}

/**
 * Chuyển số phút tính từ 00:00 sang chuỗi "HH:mm".
 */
export function formatMinutesToTime(minutes: number): string {
  const norm = ((minutes % 1440) + 1440) % 1440;
  const h = Math.floor(norm / 60);
  const m = norm % 60;
  return `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}`;
}

export interface TimeInterval {
  startMin: number;
  endMin: number;
}

export interface ParsedOpeningHours {
  isOpenAllDay: boolean;
  intervals: TimeInterval[];
  rawText: string;
}

/**
 * Phân tích chuỗi hoặc JSON openingHours từ cơ sở dữ liệu.
 * Hỗ trợ các định dạng:
 * - "Mở cả ngày", "24/7", "24/24"
 * - "07:30 - 17:00"
 * - "07:00 - 11:30, 13:30 - 17:00"
 * - "18:00 - 02:00" (vắt qua nửa đêm)
 * - Object { open: "08:00", close: "17:00" }
 */
export function parseOpeningHours(raw: any): ParsedOpeningHours | null {
  if (!raw) return null;

  // Trường hợp object { open, close }
  if (typeof raw === "object" && !Array.isArray(raw)) {
    if (raw.open && raw.close) {
      const startMin = parseTimeToMinutes(String(raw.open));
      const endMin = parseTimeToMinutes(String(raw.close));
      if (startMin != null && endMin != null) {
        const text = `${raw.open} - ${raw.close}`;
        if (endMin < startMin) {
          // Vắt qua nửa đêm
          return {
            isOpenAllDay: false,
            intervals: [
              { startMin, endMin: 1440 },
              { startMin: 0, endMin },
            ],
            rawText: text,
          };
        }
        return {
          isOpenAllDay: false,
          intervals: [{ startMin, endMin }],
          rawText: text,
        };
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
    return {
      isOpenAllDay: true,
      intervals: [{ startMin: 0, endMin: 1440 }],
      rawText: str,
    };
  }

  // Tách các dải thời gian: "07:00 - 11:30, 13:30 - 17:00"
  const rangeRegex = /(\d{1,2}[:h]\d{2}|\d{1,2})\s*[-–—to]\s*(\d{1,2}[:h]\d{2}|\d{1,2})/gi;
  const intervals: TimeInterval[] = [];
  let match: RegExpExecArray | null;

  while ((match = rangeRegex.exec(str)) !== null) {
    const startStr = match[1];
    const endStr = match[2];
    const startMin = parseTimeToMinutes(startStr);
    const endMin = parseTimeToMinutes(endStr);

    if (startMin != null && endMin != null) {
      if (endMin < startMin) {
        // Vắt qua nửa đêm, ví dụ 18:00 - 02:00
        intervals.push({ startMin, endMin: 1440 });
        intervals.push({ startMin: 0, endMin });
      } else {
        intervals.push({ startMin, endMin });
      }
    }
  }

  if (intervals.length === 0) return null;

  return {
    isOpenAllDay: false,
    intervals,
    rawText: str,
  };
}

/**
 * Kiểm tra xem một thời điểm có nằm trong khung giờ mở cửa hay không.
 */
export function isPlaceOpenAtTime(
  scheduledTime: string,
  openingHoursRaw: any
): { isOpen: boolean; reason?: string; openingHoursText?: string } {
  const parsed = parseOpeningHours(openingHoursRaw);
  if (!parsed) {
    // Không có dữ liệu giờ mở cửa -> coi như mở cửa
    return { isOpen: true };
  }

  if (parsed.isOpenAllDay) {
    return { isOpen: true, openingHoursText: parsed.rawText };
  }

  const scheduledMin = parseTimeToMinutes(scheduledTime);
  if (scheduledMin == null) {
    return { isOpen: true, openingHoursText: parsed.rawText };
  }

  // Cho phép dung sai 15 phút trước giờ mở hoặc sau giờ đóng
  const TOLERANCE_MINS = 15;
  const match = parsed.intervals.some(
    (int) =>
      scheduledMin >= int.startMin - TOLERANCE_MINS &&
      scheduledMin <= int.endMin + TOLERANCE_MINS
  );

  if (!match) {
    return {
      isOpen: false,
      openingHoursText: parsed.rawText,
      reason: `Đóng cửa vào lúc ${scheduledTime} (Giờ mở cửa: ${parsed.rawText})`,
    };
  }

  return { isOpen: true, openingHoursText: parsed.rawText };
}

// ============================================================
// Duration & Feasibility Calculator
// ============================================================

/**
 * Lấy thời lượng tham quan khuyến nghị (phút) cho địa điểm.
 * Ưu tiên:
 * 1. avgDuration từ DB
 * 2. visit_duration_mins từ poiEnricher (từ điển địa danh)
 * 3. Mặc định theo danh mục (category)
 */
export function getRecommendedDuration(place: {
  category: string;
  avgDuration?: number | null;
  name?: string;
  tags?: string[];
  description?: string | null;
}): number {
  if (typeof place.avgDuration === "number" && place.avgDuration > 0) {
    return place.avgDuration;
  }

  // Tra cứu poiEnricher nếu có
  if (place.name) {
    const features = inferPlaceFeatures({
      name: place.name,
      category: place.category,
      tags: place.tags || [],
      description: place.description || null,
    });
    if (features.visit_duration_mins && features.visit_duration_mins > 0) {
      return features.visit_duration_mins;
    }
  }

  // Mặc định an toàn theo category
  switch (place.category) {
    case "RESTAURANT":
      return 45;
    case "ACTIVITY":
      return 90;
    case "HOTEL":
      return 480; // qua đêm
    case "ATTRACTION":
    default:
      return 60;
  }
}

// ============================================================
// Full Itinerary Feasibility Verification
// ============================================================

export interface ScheduleValidationResult {
  hasIssues: boolean;
  issues: Array<{
    dayIndex: number;
    activityIndex: number;
    activityTitle: string;
    placeId: string;
    issue: ActivityScheduleIssue;
  }>;
  summary: {
    closedCount: number;
    insufficientDurationCount: number;
    overlapCount: number;
  };
  validationErrors: string[];
}

/**
 * Kiểm định toàn bộ lịch trình về mặt thời gian và giờ hoạt động.
 * 1. Điểm đến đóng cửa vào thời gian dự kiến (CLOSED_HOURS).
 * 2. Thời gian tham quan không đủ (INSUFFICIENT_DURATION).
 * 3. Lịch trình quá dày / trùng lặp (SCHEDULE_TOO_PACKED).
 *
 * Hàm sẽ gán trực tiếp `act.scheduleIssue` lên các hoạt động vi phạm.
 */
export function validateScheduleFeasibility(
  days: FinalDay[],
  vehicle: VehicleMode = "car"
): ScheduleValidationResult {
  const resultIssues: ScheduleValidationResult["issues"] = [];
  const validationErrors: string[] = [];
  let closedCount = 0;
  let insufficientDurationCount = 0;
  let overlapCount = 0;

  for (const day of days) {
    const activities = day.activities || [];

    for (let i = 0; i < activities.length; i++) {
      const act = activities[i];
      // Bỏ qua khách sạn nghỉ đêm
      if (act.slot === "hotel_stay" || act.costIncludedInAccommodation) continue;

      const place = act.place;
      const scheduledMin = parseTimeToMinutes(act.time);
      let issueForActivity: ActivityScheduleIssue | undefined;

      // ── 1. Kiểm tra Giờ mở cửa (Opening Hours) ────────────────
      if (place.openingHours && act.time) {
        const check = isPlaceOpenAtTime(act.time, place.openingHours);
        if (!check.isOpen) {
          closedCount++;
          issueForActivity = {
            code: "CLOSED_HOURS",
            severity: "error",
            message: `Điểm đến "${place.name}" đóng cửa vào thời gian dự kiến ${act.time} (Giờ mở cửa: ${check.openingHoursText}).`,
            openingHours: check.openingHoursText,
            scheduledTime: act.time,
          };

          validationErrors.push(
            `Ngày ${day.dayIndex}: Điểm đến "${place.name}" (${act.time}) đóng cửa theo giờ niêm yết (${check.openingHoursText}).`
          );
        }
      }

      // ── 2. Kiểm tra Thời lượng & Lịch trình quá dày ───────────
      if (!issueForActivity && i < activities.length - 1) {
        const nextAct = activities[i + 1];
        if (nextAct.slot !== "hotel_stay") {
          const nextScheduledMin = parseTimeToMinutes(nextAct.time);

          if (scheduledMin != null && nextScheduledMin != null) {
            const timeSpanBetween = nextScheduledMin - scheduledMin;

            if (timeSpanBetween > 0) {
              const recDuration = getRecommendedDuration({
                category: place.category,
                avgDuration: place.avgDuration,
                name: place.name,
                tags: place.tags,
              });

              // Tính thời gian di chuyển từ điểm i sang điểm i+1
              const leg = calculateLegInfo(
                place.name,
                place.latitude,
                place.longitude,
                nextAct.place.name,
                nextAct.place.latitude,
                nextAct.place.longitude,
                vehicle
              );
              const travelMinutes = leg.estimatedMinutes;

              // Thời gian còn lại để tham quan
              const allocatedVisitMin = timeSpanBetween - travelMinutes;

              // A. Lịch trình quá dày: Kết thúc tham quan + di chuyển > giờ bắt đầu điểm tiếp theo (+15p dung sai)
              const estimatedArrivalAtNext = scheduledMin + recDuration + travelMinutes;
              if (estimatedArrivalAtNext > nextScheduledMin + 15) {
                overlapCount++;
                const arriveStr = formatMinutesToTime(estimatedArrivalAtNext);
                issueForActivity = {
                  code: "SCHEDULE_TOO_PACKED",
                  severity: "warning",
                  message: `Lịch trình quá dày: "${place.name}" (${act.time} + ${recDuration}p trải nghiệm) + ~${travelMinutes}p di chuyển sẽ đến "${nextAct.place.name}" lúc ${arriveStr}, muộn hơn giờ dự kiến ${nextAct.time}.`,
                  expectedDuration: recDuration,
                  allocatedDuration: Math.max(0, allocatedVisitMin),
                  scheduledTime: act.time,
                };

                validationErrors.push(
                  `Ngày ${day.dayIndex}: Lịch trình quá dày giữa "${place.name}" và "${nextAct.place.name}" (dự kiến đến lúc ${arriveStr}, muộn hơn mốc ${nextAct.time}).`
                );
              }
              // B. Thời gian tham quan không đủ: Thời gian khả dụng < 60% thời lượng khuyến nghị (và thiếu >= 20p)
              else if (
                allocatedVisitMin < recDuration * 0.6 &&
                recDuration - allocatedVisitMin >= 20
              ) {
                insufficientDurationCount++;
                issueForActivity = {
                  code: "INSUFFICIENT_DURATION",
                  severity: "warning",
                  message: `Thời gian tại "${place.name}" dự kiến chỉ có ~${allocatedVisitMin} phút (sau khi trừ ~${travelMinutes}p di chuyển), không đủ so với thời lượng tham quan khuyến nghị là ${recDuration} phút.`,
                  expectedDuration: recDuration,
                  allocatedDuration: allocatedVisitMin,
                  scheduledTime: act.time,
                };

                validationErrors.push(
                  `Ngày ${day.dayIndex}: Thời gian tham quan "${place.name}" chỉ có ~${allocatedVisitMin} phút, không đủ so với khuyến nghị ${recDuration} phút.`
                );
              }
            }
          }
        }
      }

      // Gắn issue lên activity nếu có
      if (issueForActivity) {
        act.scheduleIssue = issueForActivity;
        resultIssues.push({
          dayIndex: day.dayIndex,
          activityIndex: i,
          activityTitle: place.name,
          placeId: place.id,
          issue: issueForActivity,
        });
      }
    }
  }

  return {
    hasIssues: resultIssues.length > 0,
    issues: resultIssues,
    summary: {
      closedCount,
      insufficientDurationCount,
      overlapCount,
    },
    validationErrors,
  };
}
