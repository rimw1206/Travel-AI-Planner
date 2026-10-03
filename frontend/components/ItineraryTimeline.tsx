import React from "react";

// Định nghĩa cấu trúc dữ liệu tạm thời cho một địa điểm/hoạt động
export interface ItineraryItem {
  id?: string;
  time?: string;
  placeName: string;
  description?: string;
  type?: "HOTEL" | "FOOD" | "ATTRACTION" | "TRANSPORT";
  estimatedCostVnd?: number;
}

export interface DayPlan {
  dayIndex: number;
  estimatedCostVnd: number;
  items: ItineraryItem[]; // Thay thế kiểu unknown[] cũ
}

const formatVND = (amount: number) => {
  return new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
  }).format(amount);
};

export default function ItineraryTimeline({ days }: { days: DayPlan[] }) {
  if (!days || days.length === 0)
    return <p className="text-gray-500">Chưa có dữ liệu lịch trình.</p>;

  // Icon cơ bản dựa theo loại hoạt động
  const getIcon = (type?: string) => {
    switch (type) {
      case "HOTEL":
        return "🏨";
      case "FOOD":
        return "🍜";
      case "TRANSPORT":
        return "🚗";
      default:
        return "📍";
    }
  };

  return (
    <div className="space-y-8">
      {days.map((day) => (
        <div
          key={day.dayIndex}
          className="bg-white border border-gray-200 rounded-2xl overflow-hidden shadow-sm"
        >
          {/* Header của một ngày */}
          <div className="bg-blue-50/50 px-6 py-4 border-b border-gray-200 flex justify-between items-center">
            <h3 className="text-lg font-bold text-blue-900">
              Ngày {day.dayIndex}
            </h3>
            <span className="text-sm font-semibold text-gray-600 bg-white px-3 py-1 rounded-full border border-gray-200">
              Chi phí: {formatVND(day.estimatedCostVnd)}
            </span>
          </div>

          {/* Danh sách hoạt động (Timeline) */}
          <div className="p-6">
            <div className="relative border-l-2 border-blue-100 ml-3 space-y-8">
              {day.items && day.items.length > 0 ? (
                day.items.map((item, index) => (
                  <div key={index} className="relative pl-6">
                    {/* Chấm tròn trên timeline */}
                    <span className="absolute -left-[17px] top-1 bg-white border-2 border-blue-400 w-8 h-8 rounded-full flex items-center justify-center text-sm shadow-sm">
                      {getIcon(item.type)}
                    </span>

                    {/* Nội dung hoạt động */}
                    <div className="bg-gray-50 rounded-xl p-4 border border-gray-100 hover:border-blue-200 transition-colors">
                      <div className="flex justify-between items-start mb-1">
                        <h4 className="font-semibold text-gray-900">
                          {item.placeName}
                        </h4>
                        {item.time && (
                          <span className="text-xs font-medium text-blue-600 bg-blue-50 px-2 py-1 rounded-md">
                            {item.time}
                          </span>
                        )}
                      </div>
                      {item.description && (
                        <p className="text-sm text-gray-600 mt-2">
                          {item.description}
                        </p>
                      )}
                      {item.estimatedCostVnd !== undefined &&
                        item.estimatedCostVnd > 0 && (
                          <p className="text-xs font-medium text-gray-500 mt-3 pt-3 border-t border-gray-200">
                            Dự kiến: {formatVND(item.estimatedCostVnd)}
                          </p>
                        )}
                    </div>
                  </div>
                ))
              ) : (
                <div className="pl-6 text-sm text-gray-400 italic">
                  Lịch trình ngày này đang trống.
                </div>
              )}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
