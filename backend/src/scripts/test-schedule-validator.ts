import {
  parseTimeToMinutes,
  formatMinutesToTime,
  parseOpeningHours,
  isPlaceOpenAtTime,
  validateScheduleFeasibility,
} from "../services/planner/scheduleValidator";
import { FinalDay } from "../services/planner/types";

function assert(cond: boolean, msg: string) {
  if (!cond) {
    console.error(`❌ FAILED: ${msg}`);
    process.exit(1);
  }
  console.log(`✅ PASSED: ${msg}`);
}

console.log("=== KIỂM THỬ SCHEDULE & TEMPORAL FEASIBILITY VALIDATOR ===");

// 1. Kiểm tra parseTimeToMinutes & formatMinutesToTime
assert(parseTimeToMinutes("07:30") === 450, "07:30 -> 450 phút");
assert(parseTimeToMinutes("14:00") === 840, "14:00 -> 840 phút");
assert(formatMinutesToTime(450) === "07:30", "450 phút -> 07:30");
assert(formatMinutesToTime(840) === "14:00", "840 phút -> 14:00");

// 2. Kiểm tra phân tích Opening Hours
const oh1 = parseOpeningHours("07:30 - 17:00");
assert(oh1 !== null && oh1.intervals.length === 1, "Parse được dải 07:30 - 17:00");
assert(oh1?.intervals[0].startMin === 450 && oh1?.intervals[0].endMin === 1020, "Dải phút 450 -> 1020");

const oh2 = parseOpeningHours("07:00 - 11:30, 13:30 - 17:00");
assert(oh2 !== null && oh2.intervals.length === 2, "Parse được 2 ca làm việc (nghỉ trưa)");

const ohOvernight = parseOpeningHours("18:00 - 02:00");
assert(ohOvernight !== null && ohOvernight.intervals.length === 2, "Parse được giờ mở cửa vắt qua nửa đêm");

const ohAllDay = parseOpeningHours("Mở cả ngày");
assert(ohAllDay !== null && ohAllDay.isOpenAllDay === true, "Parse được 'Mở cả ngày'");

// 3. Kiểm tra isPlaceOpenAtTime
const checkDaytimeOpen = isPlaceOpenAtTime("09:00", "07:30 - 17:00");
assert(checkDaytimeOpen.isOpen === true, "09:00 mở cửa (07:30 - 17:00)");

const checkDaytimeClosed = isPlaceOpenAtTime("20:00", "07:30 - 17:00");
assert(checkDaytimeClosed.isOpen === false, "20:00 ĐÓNG CỬA (07:30 - 17:00)");

const checkLunchBreak = isPlaceOpenAtTime("12:30", "07:00 - 11:30, 13:30 - 17:00");
assert(checkLunchBreak.isOpen === false, "12:30 ĐÓNG CỬA trong giờ nghỉ trưa");

// 4. Kiểm tra validateScheduleFeasibility
const mockDays: FinalDay[] = [
  {
    dayIndex: 1,
    theme: "Khám phá di sản và thắng cảnh",
    estimatedCost: 200000,
    activities: [
      {
        slot: "morning_activity",
        time: "08:00",
        placeId: "p1",
        note: "Tham quan bảo tàng",
        filledBy: "backend_fallback",
        costVnd: 50000,
        place: {
          id: "p1",
          name: "Bảo Tàng Điêu Khắc Chăm",
          category: "ATTRACTION",
          tags: [],
          address: "Đà Nẵng",
          avgPriceVnd: 50000,
          latitude: 16.0601,
          longitude: 108.2234,
          avgDuration: 90,
          openingHours: "07:30 - 17:00",
        },
      },
      {
        // Hoạt động 2 quá sát hoạt động 1: 08:00 + 90p tham quan = 09:30, di chuyển 20p -> 09:50 mới đến nơi, nhưng lịch trình để 08:45!
        slot: "lunch",
        time: "08:45",
        placeId: "p2",
        note: "Ăn sớm",
        filledBy: "backend_fallback",
        costVnd: 100000,
        place: {
          id: "p2",
          name: "Quán Ăn Trưa Nghỉ Sớm",
          category: "RESTAURANT",
          tags: [],
          address: "Đà Nẵng",
          avgPriceVnd: 100000,
          latitude: 16.0612,
          longitude: 108.2269,
          avgDuration: 45,
          openingHours: "11:00 - 14:00", // 08:45 ĐÓNG CỬA!
        },
      },
      {
        slot: "afternoon_activity",
        time: "14:00",
        placeId: "p3",
        note: "Tham quan Bà Nà",
        filledBy: "backend_fallback",
        costVnd: 0,
        place: {
          id: "p3",
          name: "Bà Nà Hills Trọn Gói",
          category: "ATTRACTION",
          tags: [],
          address: "Đà Nẵng",
          avgPriceVnd: 0,
          latitude: 15.998,
          longitude: 107.995,
          avgDuration: 240, // Cần 240 phút (4 tiếng)
          openingHours: "08:00 - 18:00",
        },
      },
      {
        // Hoạt động 4 để lúc 15:00: thời gian tham quan Bà Nà chỉ còn 60p (không đủ so với 240p)
        slot: "evening_activity",
        time: "15:00",
        placeId: "p4",
        note: "Điểm tiếp theo",
        filledBy: "backend_fallback",
        costVnd: 0,
        place: {
          id: "p4",
          name: "Cầu Rồng",
          category: "ATTRACTION",
          tags: [],
          address: "Đà Nẵng",
          avgPriceVnd: 0,
          latitude: 16.0612,
          longitude: 108.2269,
          avgDuration: 60,
          openingHours: "Mở cả ngày",
        },
      },
    ],
  },
];

const validationResult = validateScheduleFeasibility(mockDays);
assert(validationResult.hasIssues === true, "Phát hiện có vấn đề tính khả thi thời gian");
assert(validationResult.summary.closedCount >= 1, `Phát hiện điểm đến đóng cửa (Quán ăn trưa mở lúc 11:00 nhưng xếp 08:45) - thực tế: ${validationResult.summary.closedCount}`);
assert(validationResult.summary.overlapCount >= 1 || validationResult.summary.insufficientDurationCount >= 1, "Phát hiện cảnh báo lịch trình quá dày hoặc không đủ thời gian");

const closedIssue = validationResult.issues.find((i) => i.issue.code === "CLOSED_HOURS");
assert(closedIssue !== undefined, "Có issue code CLOSED_HOURS");
console.log(`   → Bắt lỗi: ${closedIssue?.issue.message}`);

const packedIssue = validationResult.issues.find(
  (i) => i.issue.code === "SCHEDULE_TOO_PACKED" || i.issue.code === "INSUFFICIENT_DURATION"
);
assert(packedIssue !== undefined, "Có issue code SCHEDULE_TOO_PACKED hoặc INSUFFICIENT_DURATION");
console.log(`   → Bắt lỗi: ${packedIssue?.issue.message}`);

console.log("\n🎉 TẤT CẢ CÁC BÀI KIỂM THỬ KHẢ THI THỜI GIAN ĐÃ THÀNH CÔNG VƯỢT TRỘI!");
