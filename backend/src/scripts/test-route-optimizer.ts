import {
  haversineKm,
  estimateTravelMinutes,
  calculateLegInfo,
  calculateDayRoute,
  calculateTravelTimeMatrix,
  sortByProximity,
} from "../services/planner/routeOptimizer";
import { FinalActivity } from "../services/planner/types";

function assert(condition: boolean, msg: string) {
  if (!condition) {
    console.error(`❌ FAILED: ${msg}`);
    process.exit(1);
  }
  console.log(`✅ PASSED: ${msg}`);
}

console.log("=== KIỂM THỬ ROUTE OPTIMIZER & MA TRẬN THỜI GIAN ===");

// 1. Kiểm tra tính toán khoảng cách Haversine & toạ độ null
const d1 = haversineKm(16.0612, 108.2269, 16.0596, 108.2435); // Cầu Rồng -> Biển Mỹ Khê
assert(d1 > 1.5 && d1 < 2.5, `Haversine Cầu Rồng -> Mỹ Khê ~ 1.8km (thực tế: ${d1.toFixed(2)}km)`);
assert(haversineKm(null, 108.2, 16.0, 108.2) === 0, "Haversine với toạ độ null trả về 0");

// 2. Kiểm tra ma trận thời gian & phương tiện
const distRoad = 3.0; // 3km đường bộ
const timeCar = estimateTravelMinutes(distRoad, "car");
const timeBike = estimateTravelMinutes(distRoad, "bike");
const timeWalk = estimateTravelMinutes(distRoad, "walking");

assert(timeCar > 8 && timeCar <= 16, `Thời gian ô tô cho 3km: ~${timeCar} phút (hợp lý trong phố)`);
assert(timeBike >= 6 && timeBike <= 12, `Thời gian xe máy cho 3km: ~${timeBike} phút`);
assert(timeWalk > 30, `Thời gian đi bộ cho 3km: ~${timeWalk} phút`);

// 3. Kiểm tra chặng thiếu toạ độ
const legMissing = calculateLegInfo(
  "Quán Ăn Bí Ẩn",
  null,
  null,
  "Cầu Rồng",
  16.0612,
  108.2269
);
assert(legMissing.missingCoords === true, "Đánh dấu rõ chặng thiếu toạ độ");
assert(legMissing.status === "missing_coords", "Status là missing_coords");
assert(legMissing.warning !== undefined && legMissing.warning.includes("Quán Ăn Bí Ẩn"), "Có cảnh báo tên địa điểm thiếu toạ độ");
assert(legMissing.distanceKm === 0, "DistanceKm = 0");

const legValid = calculateLegInfo(
  "Cầu Rồng",
  16.0612,
  108.2269,
  "Bãi Biển Mỹ Khê",
  16.0596,
  108.2435
);
assert(legValid.missingCoords === false, "Chặng hợp lệ có missingCoords = false");
assert(legValid.status === "calculated", "Status là calculated");
assert(legValid.distanceKm > d1, "Khoảng cách đường bộ lớn hơn đường chim bay do hệ số uốn lượn");
assert(legValid.byVehicle?.bike !== undefined, "Có thông tin thời gian xe máy");
assert(legValid.byVehicle?.car !== undefined, "Có thông tin thời gian ô tô");

// 4. Kiểm tra calculateDayRoute với danh sách activities có lẫn địa điểm thiếu toạ độ
const mockActivities: FinalActivity[] = [
  {
    slot: "breakfast",
    time: "07:30",
    placeId: "p1",
    note: "Ăn sáng",
    filledBy: "backend_fallback",
    costVnd: 50000,
    place: {
      id: "p1",
      name: "Bún Chả Cá 109",
      category: "RESTAURANT",
      tags: [],
      address: "109 Nguyễn Chí Thanh",
      avgPriceVnd: 50000,
      latitude: 16.0712,
      longitude: 108.2215,
    },
  },
  {
    slot: "morning_activity",
    time: "09:00",
    placeId: "p2",
    note: "Tham quan bảo tàng",
    filledBy: "backend_fallback",
    costVnd: 0,
    place: {
      id: "p2",
      name: "Bảo Tàng Điêu Khắc Chăm",
      category: "ATTRACTION",
      tags: [],
      address: "Số 2 đường 2/9",
      avgPriceVnd: 0,
      latitude: 16.0601,
      longitude: 108.2234,
    },
  },
  {
    slot: "lunch",
    time: "12:00",
    placeId: "p3",
    note: "Ăn trưa",
    filledBy: "backend_fallback",
    costVnd: 100000,
    place: {
      id: "p3",
      name: "Quán Ăn Gia Truyền (Chưa Có GPS)",
      category: "RESTAURANT",
      tags: [],
      address: "Ngõ nhỏ",
      avgPriceVnd: 100000,
      latitude: null, // THIẾU TỌA ĐỘ
      longitude: null,
    },
  },
  {
    slot: "afternoon_activity",
    time: "14:30",
    placeId: "p4",
    note: "Check-in Cầu Rồng",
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
    },
  },
];

const dayRoute = calculateDayRoute(mockActivities, "car");
assert(dayRoute.isEstimate === true, "Đánh dấu rõ đây là ước tính (isEstimate = true)");
assert(dayRoute.hasMissingCoords === true, "Phát hiện chặng thiếu toạ độ trong ngày");
assert(dayRoute.missingCoordsLegs === 2, `Số chặng thiếu toạ độ là 2 (p2->p3 và p3->p4), thực tế: ${dayRoute.missingCoordsLegs}`);
assert(dayRoute.totalLegs === 3, "Tổng số chặng trong ngày là 3");
assert(dayRoute.validLegs === 1, "Số chặng hợp lệ là 1 (p1->p2)");
assert(dayRoute.warning !== undefined, "Có thông báo cảnh báo tổng hợp");
assert((dayRoute.segments?.length ?? 0) === 3, "Có đủ 3 segments cho 4 activities");
assert(dayRoute.segments![0].missingCoords === false, "Chặng 1 hợp lệ");
assert(dayRoute.segments![1].missingCoords === true, "Chặng 2 thiếu toạ độ");
assert(dayRoute.segments![2].missingCoords === true, "Chặng 3 thiếu toạ độ");

// 5. Kiểm tra sortByProximity
const candidates = [
  { id: "c_null", latitude: null, longitude: null },
  { id: "c_far", latitude: 10.7769, longitude: 106.7009 }, // Sài Gòn
  { id: "c_near", latitude: 16.0615, longitude: 108.2270 }, // Gần Cầu Rồng
];
const sorted = sortByProximity(candidates, 16.0612, 108.2269);
assert(sorted[0].id === "c_near", "Điểm gần nhất đứng đầu");
assert(sorted[sorted.length - 1].id === "c_null", "Điểm thiếu toạ độ đứng cuối cùng (không bị coi là 0 km)");

// 6. Kiểm tra ma trận thời gian di chuyển (Travel Time Matrix)
const matrixResult = calculateTravelTimeMatrix([
  { name: "Cầu Rồng", latitude: 16.0612, longitude: 108.2269 },
  { name: "Biển Mỹ Khê", latitude: 16.0596, longitude: 108.2435 },
  { name: "Điểm Ẩn", latitude: null, longitude: null },
]);
assert(matrixResult.matrix.length === 3, "Ma trận kích thước 3x3");
assert(matrixResult.matrix[0][1].distanceKm > 0, "Khoảng cách giữa điểm 0 và 1 > 0");
assert(matrixResult.matrix[0][2].missingCoords === true, "Ô [0][2] được đánh dấu thiếu toạ độ");
assert(matrixResult.matrix[0][0].status === "same_location", "Đường chéo chính là cùng địa điểm");

console.log("\n🎉 TẤT CẢ CÁC BÀI KIỂM THỬ ĐÃ THÀNH CÔNG VƯỢT TRỘI!");
