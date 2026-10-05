import React from "react";

export default function MapView() {
  return (
    <div className="w-full h-[600px] bg-blue-50/50 rounded-2xl border border-gray-200 overflow-hidden relative flex items-center justify-center">
      {/* Lưới nền giả lập bản đồ */}
      <div
        className="absolute inset-0 opacity-20"
        style={{
          backgroundImage: "radial-gradient(#3b82f6 1px, transparent 1px)",
          backgroundSize: "30px 30px",
        }}
      ></div>

      {/* Các điểm ghim (Pins) hoạt hình giả lập */}
      <div className="absolute top-1/4 left-1/3 hover:scale-125 transition-transform cursor-pointer">
        <div className="bg-white p-2 rounded-full shadow-md border-2 border-blue-500 animate-bounce">
          📍 Sân bay
        </div>
      </div>
      <div className="absolute top-1/2 left-1/2 hover:scale-125 transition-transform cursor-pointer">
        <div
          className="bg-white p-2 rounded-full shadow-md border-2 border-orange-500 animate-bounce"
          style={{ animationDelay: "0.2s" }}
        >
          🍜 Quán ăn
        </div>
      </div>
      <div className="absolute bottom-1/3 right-1/4 hover:scale-125 transition-transform cursor-pointer">
        <div
          className="bg-white p-2 rounded-full shadow-md border-2 border-green-500 animate-bounce"
          style={{ animationDelay: "0.4s" }}
        >
          📸 Điểm tham quan
        </div>
      </div>

      {/* Bảng thông báo ở giữa */}
      <div className="relative bg-white/90 backdrop-blur-sm p-5 rounded-xl shadow-lg text-center border border-gray-200 max-w-sm">
        <div className="text-3xl mb-2">🗺️</div>
        <h3 className="font-bold text-gray-800">Bản đồ tương tác</h3>
        <p className="text-sm text-gray-500 mt-2">
          Khu vực này sẽ kết nối với VietMap API ở các bước sau để hiển thị lộ
          trình di chuyển thực tế giữa các điểm đến.
        </p>
      </div>
    </div>
  );
}
