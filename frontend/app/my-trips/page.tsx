"use client";

import { useState } from "react";
import Link from "next/link";

// Giả lập dữ liệu các chuyến đi đã lưu
const initialTrips = [
  {
    id: "trip-1",
    title: "Khám phá Đà Nẵng - Hội An",
    destination: "Đà Nẵng",
    days: 3,
    nights: 2,
    budget: 5000000,
    date: "15/10/2026",
    status: "planned", // planned (đã chốt) hoặc draft (bản nháp)
    gradient: "from-blue-400 to-blue-600",
  },
  {
    id: "trip-2",
    title: "Nghỉ dưỡng cuối tuần Đà Lạt",
    destination: "Đà Lạt",
    days: 4,
    nights: 3,
    budget: 8500000,
    date: "20/11/2026",
    status: "draft",
    gradient: "from-green-400 to-emerald-600",
  },
  {
    id: "trip-3",
    title: "Food tour Sài Gòn",
    destination: "TP. Hồ Chí Minh",
    days: 2,
    nights: 1,
    budget: 2000000,
    date: "05/12/2026",
    status: "planned",
    gradient: "from-orange-400 to-red-500",
  },
];

export default function MyTripsPage() {
  const [trips, setTrips] = useState(initialTrips);
  const [searchQuery, setSearchQuery] = useState("");

  const formatVND = (amount: number) => {
    return new Intl.NumberFormat("vi-VN", {
      style: "currency",
      currency: "VND",
    }).format(amount);
  };

  const handleDelete = (id: string) => {
    if (confirm("Bạn có chắc chắn muốn xóa lịch trình này?")) {
      setTrips(trips.filter((trip) => trip.id !== id));
    }
  };

  const filteredTrips = trips.filter(
    (trip) =>
      trip.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      trip.destination.toLowerCase().includes(searchQuery.toLowerCase()),
  );

  return (
    <main className="min-h-screen bg-gray-50 pb-12">
      {/* Navbar đơn giản */}
      <nav className="bg-white border-b border-gray-200 px-6 py-4 sticky top-0 z-10">
        <div className="max-w-6xl mx-auto flex justify-between items-center">
          <Link
            href="/"
            className="text-xl font-bold text-gray-900 flex items-center gap-2"
          >
            ✈️ Travel AI Planner
          </Link>
          <div className="flex items-center gap-4">
            <span className="text-sm font-medium text-gray-600">
              Xin chào, Thành viên
            </span>
            <div className="w-8 h-8 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center font-bold">
              U
            </div>
          </div>
        </div>
      </nav>

      <div className="max-w-6xl mx-auto px-6 mt-8">
        {/* Header & Thanh công cụ */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">
              Lịch trình của tôi
            </h1>
            <p className="text-gray-500 mt-1">
              Quản lý và theo dõi các chuyến đi bạn đã lên kế hoạch
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="relative">
              <input
                type="text"
                placeholder="Tìm chuyến đi..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10 pr-4 py-2.5 bg-white border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-sm w-full md:w-64 transition-all"
              />
              <span className="absolute left-3 top-2.5 text-gray-400">🔍</span>
            </div>
            <Link
              href="/"
              className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 rounded-xl text-sm font-semibold transition-colors flex items-center gap-2"
            >
              <span>+</span> Tạo mới
            </Link>
          </div>
        </div>

        {/* Lưới danh sách lịch trình */}
        {filteredTrips.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredTrips.map((trip) => (
              <div
                key={trip.id}
                className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-sm hover:shadow-md transition-shadow group"
              >
                {/* Ảnh bìa (Dùng gradient thay thế tạm thời) */}
                <div
                  className={`h-32 bg-gradient-to-br ${trip.gradient} relative p-4 flex flex-col justify-between`}
                >
                  <div className="flex justify-between items-start">
                    <span
                      className={`text-xs font-semibold px-2.5 py-1 rounded-full bg-white/90 backdrop-blur-sm ${trip.status === "planned" ? "text-blue-700" : "text-orange-600"}`}
                    >
                      {trip.status === "planned" ? "Đã chốt" : "Bản nháp"}
                    </span>
                    <button className="text-white hover:bg-white/20 p-1.5 rounded-full transition-colors">
                      🔗
                    </button>
                  </div>
                  <h3 className="text-white font-bold text-lg drop-shadow-md truncate">
                    {trip.title}
                  </h3>
                </div>

                {/* Thông tin chi tiết */}
                <div className="p-5">
                  <div className="grid grid-cols-2 gap-y-3 text-sm mb-5">
                    <div>
                      <p className="text-gray-500 text-xs uppercase tracking-wider mb-0.5">
                        Điểm đến
                      </p>
                      <p className="font-medium text-gray-900">
                        {trip.destination}
                      </p>
                    </div>
                    <div>
                      <p className="text-gray-500 text-xs uppercase tracking-wider mb-0.5">
                        Thời gian
                      </p>
                      <p className="font-medium text-gray-900">
                        {trip.days}N {trip.nights}Đ
                      </p>
                    </div>
                    <div>
                      <p className="text-gray-500 text-xs uppercase tracking-wider mb-0.5">
                        Khởi hành
                      </p>
                      <p className="font-medium text-gray-900">{trip.date}</p>
                    </div>
                    <div>
                      <p className="text-gray-500 text-xs uppercase tracking-wider mb-0.5">
                        Ngân sách
                      </p>
                      <p className="font-medium text-blue-600">
                        {formatVND(trip.budget)}
                      </p>
                    </div>
                  </div>

                  {/* Nút hành động */}
                  <div className="flex gap-2 pt-4 border-t border-gray-100">
                    <Link
                      href={`/`}
                      className="flex-1 bg-gray-50 hover:bg-gray-100 text-gray-700 font-medium py-2 rounded-lg text-center text-sm transition-colors border border-gray-200"
                    >
                      Xem chi tiết
                    </Link>
                    <button
                      onClick={() => handleDelete(trip.id)}
                      className="px-3 bg-red-50 hover:bg-red-100 text-red-600 rounded-lg text-sm transition-colors border border-red-100"
                      title="Xóa lịch trình"
                    >
                      🗑️
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          /* Trạng thái trống (Empty State) */
          <div className="text-center py-20 bg-white rounded-2xl border border-gray-200 border-dashed">
            <div className="text-5xl mb-4">🧳</div>
            <h3 className="text-lg font-bold text-gray-900">
              Không tìm thấy lịch trình nào
            </h3>
            <p className="text-gray-500 mt-2">
              Bạn chưa có chuyến đi nào hoặc từ khóa tìm kiếm không khớp.
            </p>
            <Link
              href="/"
              className="inline-block mt-6 bg-blue-600 hover:bg-blue-700 text-white px-6 py-2.5 rounded-xl font-semibold transition-colors"
            >
              Bắt đầu lên kế hoạch ngay
            </Link>
          </div>
        )}
      </div>
    </main>
  );
}
