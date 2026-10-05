"use client";

import React, { useState } from "react";
import Link from "next/link";
import ItineraryTimeline from "../../components/ItineraryTimeline";

export default function PublicSharePage() {
  const [copied, setCopied] = useState(false);

  // Dữ liệu mẫu (Read-only) cho người được chia sẻ
  const sharedData = {
    authorName: "Võ Đạt Hải",
    title: "Khám phá Đà Nẵng - Hội An",
    destination: "Đà Nẵng",
    duration: "3 Ngày 2 Đêm",
    date: "15/10/2026",
    totalBudget: 5000000,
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
          },
        ],
      },
    ],
  };

  const formatVND = (amount: number) => {
    return new Intl.NumberFormat("vi-VN", {
      style: "currency",
      currency: "VND",
    }).format(amount);
  };

  const handleCopyLink = () => {
    navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handlePrintPDF = () => {
    window.print();
  };

  return (
    <main className="min-h-screen bg-gray-50 pb-12">
      {/* Navbar ẩn khi in PDF (print:hidden) */}
      <nav className="bg-white border-b border-gray-200 px-6 py-4 print:hidden">
        <div className="max-w-4xl mx-auto flex justify-between items-center">
          <Link
            href="/"
            className="text-xl font-bold text-gray-900 flex items-center gap-2"
          >
            ✈️ Travel AI Planner
          </Link>
          <Link
            href="/login"
            className="text-sm font-semibold text-blue-600 hover:text-blue-700 bg-blue-50 px-4 py-2 rounded-full transition-colors"
          >
            Tự tạo lịch trình của bạn
          </Link>
        </div>
      </nav>

      {/* Header (Ảnh bìa) */}
      <div className="bg-gradient-to-r from-blue-600 to-indigo-700 text-white py-16 px-6">
        <div className="max-w-4xl mx-auto text-center">
          <span className="inline-block px-3 py-1 bg-white/20 backdrop-blur-sm rounded-full text-xs font-semibold tracking-wider uppercase mb-4">
            Lịch trình được chia sẻ
          </span>
          <h1 className="text-3xl md:text-5xl font-bold mb-4">
            {sharedData.title}
          </h1>
          <div className="flex flex-wrap justify-center gap-x-6 gap-y-2 text-blue-100 text-sm font-medium">
            <span className="flex items-center gap-1">
              📍 {sharedData.destination}
            </span>
            <span className="flex items-center gap-1">
              ⏱️ {sharedData.duration}
            </span>
            <span className="flex items-center gap-1">
              📅 {sharedData.date}
            </span>
            <span className="flex items-center gap-1">
              ✍️ Bởi {sharedData.authorName}
            </span>
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-6 -mt-8 relative z-10">
        {/* Thanh công cụ (Ẩn khi in) */}
        <div className="bg-white p-4 rounded-2xl shadow-md border border-gray-100 flex flex-wrap items-center justify-between gap-4 mb-8 print:hidden">
          <div className="text-sm text-gray-600">
            Tổng ngân sách dự kiến:{" "}
            <strong className="text-gray-900 text-lg ml-1">
              {formatVND(sharedData.totalBudget)}
            </strong>
          </div>
          <div className="flex gap-2 w-full sm:w-auto">
            <button
              onClick={handleCopyLink}
              className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 font-medium rounded-xl transition-colors text-sm"
            >
              <span>{copied ? "✅ Đã sao chép" : "🔗 Copy Link"}</span>
            </button>
            <button
              onClick={handlePrintPDF}
              className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2 bg-blue-50 hover:bg-blue-100 text-blue-700 font-medium rounded-xl transition-colors text-sm border border-blue-200"
            >
              <span>🖨️ Xuất PDF</span>
            </button>
          </div>
        </div>

        {/* Khu vực hiển thị Timeline tái sử dụng lại component cũ */}
        <div className="bg-white p-6 md:p-8 rounded-2xl shadow-sm border border-gray-100">
          <h2 className="text-2xl font-bold text-gray-900 mb-6 border-b border-gray-100 pb-4">
            Chi tiết chuyến đi
          </h2>
          <ItineraryTimeline days={sharedData.days as any} />
        </div>

        {/* Footer kêu gọi hành động (Call to Action) ẩn khi in */}
        <div className="mt-12 bg-blue-600 rounded-2xl p-8 text-center text-white print:hidden shadow-lg">
          <h3 className="text-2xl font-bold mb-3">
            Bạn đã sẵn sàng cho chuyến đi của riêng mình?
          </h3>
          <p className="text-blue-100 mb-6">
            Trợ lý AI của chúng tôi sẽ giúp bạn lên kế hoạch chi tiết chỉ trong
            vài giây.
          </p>
          <Link
            href="/"
            className="inline-block bg-white text-blue-600 font-bold px-8 py-3.5 rounded-xl shadow hover:shadow-lg hover:-translate-y-0.5 transition-all"
          >
            Trải nghiệm Travel AI Planner
          </Link>
        </div>
      </div>
    </main>
  );
}
