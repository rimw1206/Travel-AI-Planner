"use client";

import { useState } from "react";
import ItineraryTimeline from "../components/ItineraryTimeline";
import AIChatSidebar from "../components/AIChatSidebar";
import MapView from "../components/MapView";
import BudgetSummary from "../components/BudgetSummary";

export default function HomePage() {
  const [message, setMessage] = useState(
    "Lên lịch trình 3 ngày 2 đêm ở Đà Nẵng cho 2 người, ngân sách 5 triệu",
  );
  const [result, setResult] = useState<any | null>(null);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<"timeline" | "map">("timeline");

  // Hàm mô phỏng gọi API Backend
  async function handleSubmit() {
    if (!message.trim()) return;
    setLoading(true);

    // Giả lập thời gian AI đang xử lý (2.5 giây)
    setTimeout(() => {
      // DỮ LIỆU GIẢ (Mock Data) chuẩn cấu trúc
      const mockData = {
        explanation:
          "Dựa trên yêu cầu đi Đà Nẵng 3 ngày 2 đêm với ngân sách 5 triệu cho 2 người, hệ thống đề xuất lịch trình ưu tiên ẩm thực địa phương và các điểm tham quan miễn phí hoặc giá rẻ để tối ưu chi phí.",
        budgetSummary: {
          totalBudgetVnd: 5000000,
          estimatedTotalCostVnd: 4200000,
          isOverBudget: false,
          overBudgetByVnd: 0,
        },
        days: [
          {
            dayIndex: 1,
            estimatedCostVnd: 1200000,
            items: [
              {
                placeName: "Sân bay Đà Nẵng - Về khách sạn",
                type: "TRANSPORT",
                time: "09:00",
                description:
                  "Bắt taxi từ sân bay về khách sạn ven biển Mỹ Khê cất hành lý.",
                estimatedCostVnd: 150000,
              },
              {
                placeName: "Mì Quảng Bà Mua",
                type: "FOOD",
                time: "11:30",
                description: "Ăn trưa đặc sản Mì Quảng ếch/tôm thịt.",
                estimatedCostVnd: 100000,
              },
              {
                placeName: "Bán đảo Sơn Trà & Chùa Linh Ứng",
                type: "ATTRACTION",
                time: "15:00",
                description:
                  "Thuê xe máy tham quan Chùa Linh Ứng, ngắm toàn cảnh thành phố.",
                estimatedCostVnd: 150000,
              },
              {
                placeName: "Hải sản Năm Đảnh",
                type: "FOOD",
                time: "18:30",
                description: "Ăn tối hải sản bình dân, ngon và rẻ.",
                estimatedCostVnd: 800000,
              },
            ],
          },
          {
            dayIndex: 2,
            estimatedCostVnd: 1800000,
            items: [
              {
                placeName: "Bún chả cá Bà Phiến",
                type: "FOOD",
                time: "07:30",
                description: "Ăn sáng nhẹ nhàng.",
                estimatedCostVnd: 80000,
              },
              {
                placeName: "Phố cổ Hội An",
                type: "ATTRACTION",
                time: "14:00",
                description: "Di chuyển vào Hội An, dạo phố cổ, uống nước Mót.",
                estimatedCostVnd: 500000,
              },
              {
                placeName: "Cơm gà Bà Buội (Hội An)",
                type: "FOOD",
                time: "19:00",
                description: "Thưởng thức cơm gà đặc sản Hội An.",
                estimatedCostVnd: 220000,
              },
              {
                placeName: "Chợ đêm Hội An & Đi thuyền thả hoa đăng",
                type: "ATTRACTION",
                time: "20:30",
                description: "Trải nghiệm đi thuyền trên sông Hoài.",
                estimatedCostVnd: 1000000,
              },
            ],
          },
          {
            dayIndex: 3,
            estimatedCostVnd: 1200000,
            items: [
              {
                placeName: "Bãi biển Mỹ Khê",
                type: "ATTRACTION",
                time: "06:00",
                description: "Tắm biển sớm, ngắm bình minh.",
                estimatedCostVnd: 0,
              },
              {
                placeName: "Chợ Cồn",
                type: "ATTRACTION",
                time: "09:30",
                description:
                  "Mua sắm đặc sản làm quà (chả bò, mực rim) và ăn vặt.",
                estimatedCostVnd: 1000000,
              },
              {
                placeName: "Bánh tráng cuốn thịt heo Quán Trần",
                type: "FOOD",
                time: "12:00",
                description: "Ăn trưa trước khi ra sân bay.",
                estimatedCostVnd: 200000,
              },
            ],
          },
        ],
      };

      setResult(mockData);
      setLoading(false);
    }, 2500); // 2500ms = 2.5s
  }

  const formatVND = (amount: number) => {
    return new Intl.NumberFormat("vi-VN", {
      style: "currency",
      currency: "VND",
    }).format(amount);
  };

  return (
    <main className="min-h-screen bg-gray-50 py-12 px-4 sm:px-6">
      <div className="max-w-4xl mx-auto bg-white rounded-2xl shadow-sm border border-gray-100 p-6 sm:p-8">
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">
            ✈️ Travel AI Planner
          </h1>
          <p className="text-gray-500">
            Nền tảng lập kế hoạch du lịch thông minh
          </p>
        </div>

        <div className="space-y-4">
          <textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={3}
            placeholder="Bạn muốn đi đâu, mấy ngày, ngân sách bao nhiêu?..."
            className="w-full p-4 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all resize-none text-gray-700"
          />
          <button
            onClick={handleSubmit}
            disabled={loading}
            className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3.5 px-4 rounded-xl transition-colors disabled:bg-blue-300 disabled:cursor-not-allowed flex justify-center items-center"
          >
            {loading ? (
              <span className="flex items-center gap-2">
                <svg
                  className="animate-spin h-5 w-5 text-white"
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                >
                  <circle
                    className="opacity-25"
                    cx="12"
                    cy="12"
                    r="10"
                    stroke="currentColor"
                    strokeWidth="4"
                  ></circle>
                  <path
                    className="opacity-75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                  ></path>
                </svg>
                Đang xử lý dữ liệu...
              </span>
            ) : (
              "Tạo lịch trình mẫu (Không cần Backend)"
            )}
          </button>
        </div>

        {result && (
          <div className="mt-10 space-y-8 animate-fade-in">
            <div className="bg-blue-50 p-5 rounded-xl border border-blue-100">
              <h2 className="text-lg font-semibold text-blue-900 mb-2">
                💡 Gợi ý từ hệ thống
              </h2>
              <p className="text-blue-800 leading-relaxed text-sm">
                {result.explanation}
              </p>
            </div>

            {/* Bảng tóm tắt ngân sách mới tích hợp */}
            {result.budgetSummary && (
              <BudgetSummary data={result.budgetSummary} />
            )}

            {/* Lưới chia đôi màn hình: Timeline (trái) và AI Chat (phải) */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start mt-8"></div>

            {/* Lưới chia đôi màn hình: Timeline (trái) và AI Chat (phải) */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
              {/* Cột trái (Chiếm 2 phần): Timeline hoặc Map */}
              <div className="lg:col-span-2">
                {/* Khu vực Tabs chuyển đổi */}
                <div className="flex items-center justify-between mb-6">
                  <h3 className="text-xl font-bold text-gray-900">
                    Chi tiết hành trình
                  </h3>

                  <div className="flex bg-gray-100 p-1 rounded-lg">
                    <button
                      onClick={() => setActiveTab("timeline")}
                      className={`px-4 py-2 rounded-md text-sm font-medium transition-all ${
                        activeTab === "timeline"
                          ? "bg-white text-blue-600 shadow-sm"
                          : "text-gray-500 hover:text-gray-700"
                      }`}
                    >
                      📑 Dòng thời gian
                    </button>
                    <button
                      onClick={() => setActiveTab("map")}
                      className={`px-4 py-2 rounded-md text-sm font-medium transition-all ${
                        activeTab === "map"
                          ? "bg-white text-blue-600 shadow-sm"
                          : "text-gray-500 hover:text-gray-700"
                      }`}
                    >
                      🗺️ Bản đồ
                    </button>
                  </div>
                </div>

                {/* Render nội dung tùy theo Tab đang chọn */}
                {activeTab === "timeline" ? (
                  <ItineraryTimeline days={result.days} />
                ) : (
                  <MapView />
                )}
              </div>

              {/* Cột phải (Chiếm 1 phần): Trợ lý AI */}
              <div className="lg:col-span-1">
                <AIChatSidebar />
              </div>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
