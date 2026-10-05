import React from "react";

export interface BudgetSummaryProps {
  data: {
    totalBudgetVnd: number;
    estimatedTotalCostVnd: number;
    isOverBudget: boolean;
    overBudgetByVnd: number;
  };
}

export default function BudgetSummary({ data }: BudgetSummaryProps) {
  if (!data) return null;

  const formatVND = (amount: number) => {
    return new Intl.NumberFormat("vi-VN", {
      style: "currency",
      currency: "VND",
    }).format(amount);
  };

  // Tính toán phần trăm ngân sách đã sử dụng để vẽ thanh tiến độ
  const usagePercentage =
    data.totalBudgetVnd > 0
      ? (data.estimatedTotalCostVnd / data.totalBudgetVnd) * 100
      : 0;

  // Giới hạn thanh tiến độ tối đa 100% để giao diện không bị vỡ
  const barWidth = Math.min(usagePercentage, 100);

  // Xác định màu sắc dựa trên mức độ tiêu hao
  const getBarColor = () => {
    if (data.isOverBudget) return "bg-red-500";
    if (usagePercentage > 85) return "bg-orange-500";
    return "bg-green-500";
  };

  return (
    <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm">
      <div className="bg-gray-50 px-5 py-4 border-b border-gray-200 flex items-center justify-between">
        <h3 className="font-bold text-gray-800 flex items-center gap-2">
          <span>💰</span> Quản lý Ngân sách
        </h3>
        <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-white border border-gray-200 text-gray-600">
          {usagePercentage.toFixed(1)}% đã dùng
        </span>
      </div>

      <div className="p-5">
        {/* Số liệu tổng quan */}
        <div className="grid grid-cols-2 gap-4 mb-5">
          <div className="p-3 bg-gray-50 rounded-lg border border-gray-100">
            <p className="text-xs font-medium text-gray-500 mb-1 uppercase tracking-wider">
              Ngân sách dự kiến
            </p>
            <p className="text-xl font-bold text-gray-900">
              {formatVND(data.totalBudgetVnd)}
            </p>
          </div>
          <div
            className={`p-3 rounded-lg border ${data.isOverBudget ? "bg-red-50 border-red-100" : "bg-green-50 border-green-100"}`}
          >
            <p className="text-xs font-medium mb-1 uppercase tracking-wider text-gray-500">
              Chi phí ước tính
            </p>
            <p
              className={`text-xl font-bold ${data.isOverBudget ? "text-red-700" : "text-green-700"}`}
            >
              {formatVND(data.estimatedTotalCostVnd)}
            </p>
          </div>
        </div>

        {/* Thanh tiến độ (Progress Bar) */}
        <div className="mb-2">
          <div className="w-full bg-gray-200 rounded-full h-2.5">
            <div
              className={`h-2.5 rounded-full transition-all duration-1000 ease-out ${getBarColor()}`}
              style={{ width: `${barWidth}%` }}
            ></div>
          </div>
        </div>

        {/* Chú thích tiến độ */}
        <div className="flex justify-between text-xs text-gray-500 mb-4">
          <span>0 ₫</span>
          <span>{formatVND(data.totalBudgetVnd)}</span>
        </div>

        {/* Cảnh báo vượt ngân sách */}
        {data.isOverBudget && (
          <div className="mt-2 flex items-start gap-3 p-3 bg-red-50 rounded-lg border border-red-100 animate-pulse">
            <span className="text-red-500 mt-0.5">⚠️</span>
            <div>
              <p className="text-sm font-semibold text-red-800">
                Cảnh báo vượt ngân sách!
              </p>
              <p className="text-sm text-red-600 mt-0.5">
                Lịch trình đang vượt quá giới hạn{" "}
                <strong>{formatVND(data.overBudgetByVnd)}</strong>. Bạn có thể
                yêu cầu Trợ lý AI tinh chỉnh lại điểm đến hoặc thay đổi quán ăn
                để tối ưu chi phí.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
