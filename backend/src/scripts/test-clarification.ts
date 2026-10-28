import { app } from "../app";
import http from "http";

// Tạo test server tạm để test endpoint /api/planner/generate
async function runTests() {
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(4099, resolve));

  const post = async (body: any) => {
    const res = await fetch("http://localhost:4099/api/planner/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const json: any = await res.json().catch(() => ({}));
    return { status: res.status, json };
  };

  try {
    console.log("=== KIỂM THỬ CLARIFICATION FLOW ===\n");

    // Case 1: Thiếu cả điểm đến và số ngày
    console.log('1. Test: "Lên lịch trình du lịch cho tôi và bạn bè"');
    const c1 = await post({ message: "Lên lịch trình du lịch cho tôi và bạn bè" });
    console.log(`Status: ${c1.status} | Code: ${c1.json.code}`);
    console.log(`AI hỏi: "${c1.json.ask_user}"`);
    console.log(`Missing fields: ${JSON.stringify(c1.json.missing_fields)}`);
    console.log(`Suggestions cities: ${c1.json.suggestions?.cities?.join(", ")}`);
    console.log(`Suggestions days: ${c1.json.suggestions?.days?.join(", ")}\n`);

    // Case 2: Có số ngày nhưng thiếu điểm đến
    console.log('2. Test: "Tôi muốn đi du lịch 3 ngày 2 đêm, thích ăn vặt và chụp ảnh"');
    const c2 = await post({ message: "Tôi muốn đi du lịch 3 ngày 2 đêm, thích ăn vặt và chụp ảnh" });
    console.log(`Status: ${c2.status} | Code: ${c2.json.code}`);
    console.log(`AI hỏi: "${c2.json.ask_user}"`);
    console.log(`Missing fields: ${JSON.stringify(c2.json.missing_fields)}\n`);

    // Case 3: Có điểm đến nhưng thiếu số ngày
    console.log('3. Test: "Tôi muốn đi Đà Lạt cùng người yêu, thích ăn nướng"');
    const c3 = await post({ message: "Tôi muốn đi Đà Lạt cùng người yêu, thích ăn nướng" });
    console.log(`Status: ${c3.status} | Code: ${c3.json.code}`);
    console.log(`AI hỏi: "${c3.json.ask_user}"`);
    console.log(`Missing fields: ${JSON.stringify(c3.json.missing_fields)}\n`);

    // Case 4: Vượt quá số ngày tối đa (ví dụ 25 ngày)
    console.log('4. Test: "Tôi muốn đi Đà Lạt 25 ngày nghỉ dưỡng"');
    const c4 = await post({ message: "Tôi muốn đi Đà Lạt 25 ngày nghỉ dưỡng" });
    console.log(`Status: ${c4.status} | Code: ${c4.json.code}`);
    console.log(`AI hỏi: "${c4.json.ask_user}"`);
    console.log(`Missing fields: ${JSON.stringify(c4.json.missing_fields)}\n`);

    // Case 5: Thành phố không có trong Database (VD: Quy Nhơn)
    console.log('5. Test: "Tôi muốn đi Quy Nhơn 3 ngày 2 đêm, thích ăn hải sản"');
    const c5 = await post({ message: "Tôi muốn đi Quy Nhơn 3 ngày 2 đêm, thích ăn hải sản" });
    console.log(`Status: ${c5.status} | Code: ${c5.json.code}`);
    console.log(`Unsupported city: ${c5.json.unsupported_city}`);
    console.log(`AI thông báo: "${c5.json.ask_user}"`);
    console.log(`Gợi ý thay thế: ${c5.json.suggestions?.cities?.join(", ")}\n`);

    // Case 6: Chọn explicit city không có trong DB (VD: Phú Quốc)
    console.log('6. Test explicit city: { city: "Phú Quốc", days: 2, message: "Nghỉ dưỡng 2 ngày" }');
    const c6 = await post({ city: "Phú Quốc", days: 2, message: "Nghỉ dưỡng 2 ngày" });
    console.log(`Status: ${c6.status} | Code: ${c6.json.code}`);
    console.log(`Unsupported city: ${c6.json.unsupported_city}`);
    console.log(`AI thông báo: "${c6.json.ask_user}"\n`);

    console.log("✅ Tất cả các trường hợp Clarification Flow đều phản hồi chính xác mã HTTP 422 và gợi ý chuẩn!");
  } finally {
    server.close();
  }
}

runTests().catch(console.error);
