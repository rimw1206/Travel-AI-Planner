import React, { useState, useEffect } from "react";

interface TimeRangeSelectProps {
  value: string;
  onChange: (value: string) => void;
  className?: string;
}

// Danh sách các mốc giờ 30 phút từ 05:00 đến 23:30
const TIME_OPTIONS: string[] = [];
for (let h = 5; h <= 23; h++) {
  const hh = h.toString().padStart(2, "0");
  TIME_OPTIONS.push(`${hh}:00`);
  TIME_OPTIONS.push(`${hh}:30`);
}
TIME_OPTIONS.push("23:59");

// Các khung giờ phổ biến gợi ý nhanh
const PRESET_SLOTS = [
  { label: "Sáng sớm", range: "06:30 - 08:00" },
  { label: "Ăn sáng", range: "07:30 - 08:30" },
  { label: "Tham quan sáng", range: "09:00 - 11:30" },
  { label: "Ăn trưa & Nghỉ", range: "12:00 - 13:30" },
  { label: "Chiều sớm", range: "14:00 - 16:00" },
  { label: "Trà chiều / Chill", range: "16:00 - 17:30" },
  { label: "Ăn tối", range: "18:00 - 19:30" },
  { label: "Dạo đêm", range: "20:00 - 21:30" },
  { label: "Về khách sạn", range: "22:00" },
];

export default function TimeRangeSelect({
  value,
  onChange,
  className = "",
}: TimeRangeSelectProps) {
  // Phân tích value thành startTime và endTime
  const parseTime = (val: string) => {
    const parts = val.split("-").map((s) => s.trim());
    return {
      start: parts[0] || "08:00",
      end: parts[1] || "",
    };
  };

  const parsed = parseTime(value);
  const [start, setStart] = useState(parsed.start);
  const [end, setEnd] = useState(parsed.end);
  const [isSingleTime, setIsSingleTime] = useState(!parsed.end);

  useEffect(() => {
    const p = parseTime(value);
    setStart(p.start);
    setEnd(p.end);
    setIsSingleTime(!p.end);
  }, [value]);

  const updateRange = (newStart: string, newEnd: string, single: boolean) => {
    setStart(newStart);
    setEnd(newEnd);
    setIsSingleTime(single);
    if (single || !newEnd) {
      onChange(newStart);
    } else {
      onChange(`${newStart} - ${newEnd}`);
    }
  };

  return (
    <div className={`space-y-1.5 ${className}`}>
      <div className="flex items-center gap-1.5">
        {/* Chọn Giờ Bắt Đầu */}
        <select
          value={start}
          onChange={(e) => updateRange(e.target.value, end, isSingleTime)}
          className="flex-1 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-medium text-slate-800 focus:border-brand-500 focus:outline-none"
        >
          {TIME_OPTIONS.map((t) => (
            <option key={`start-${t}`} value={t}>
              {t}
            </option>
          ))}
        </select>

        {!isSingleTime && <span className="text-xs text-slate-400 font-semibold">-</span>}

        {/* Chọn Giờ Kết Thúc */}
        {!isSingleTime && (
          <select
            value={end || start}
            onChange={(e) => updateRange(start, e.target.value, false)}
            className="flex-1 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-medium text-slate-800 focus:border-brand-500 focus:outline-none"
          >
            {TIME_OPTIONS.map((t) => (
              <option key={`end-${t}`} value={t}>
                {t}
              </option>
            ))}
          </select>
        )}

        {/* Chuyển đổi Khung giờ vs Mốc giờ đơn */}
        <button
          type="button"
          onClick={() => {
            const nextSingle = !isSingleTime;
            const nextEnd = nextSingle ? "" : "09:30";
            updateRange(start, nextEnd, nextSingle);
          }}
          title={isSingleTime ? "Chuyển sang khoảng thời gian (Từ - Đến)" : "Chuyển sang 1 mốc giờ cố định"}
          className="shrink-0 rounded-md border border-slate-200 bg-slate-100 px-2 py-1 text-[10px] font-semibold text-slate-600 hover:bg-slate-200 transition-colors"
        >
          {isSingleTime ? "+ Khoảng" : "Mốc giờ"}
        </button>
      </div>

      {/* Preset khung giờ phổ biến */}
      <div className="flex flex-wrap items-center gap-1">
        <span className="text-[10px] text-slate-400 font-medium mr-0.5">Gợi ý:</span>
        {PRESET_SLOTS.map((slot) => {
          const isSelected = value === slot.range;
          return (
            <button
              type="button"
              key={slot.label}
              onClick={() => onChange(slot.range)}
              className={`rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors ${
                isSelected
                  ? "bg-brand-600 text-white font-semibold"
                  : "bg-slate-100 text-slate-600 hover:bg-brand-50 hover:text-brand-700"
              }`}
            >
              {slot.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
