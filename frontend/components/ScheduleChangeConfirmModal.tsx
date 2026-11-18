import { useEffect } from "react";
import type { PendingScheduleChange, ScheduleFeasibilityIssue } from "../lib/types";
import { IconAlert, IconCheck, IconArrowRight, IconClock, IconRoute } from "./Icons";

export interface ScheduleChangeConfirmModalProps {
  pendingChange: PendingScheduleChange;
  onConfirm: () => void;
  onCancel: () => void;
}

function getIssueIcon(type: ScheduleFeasibilityIssue["type"]): string {
  switch (type) {
    case "distance":
      return "🚗";
    case "travel_time":
      return "⏱️";
    case "long_leg":
      return "🛣️";
    case "opening_hours":
      return "🕒";
    case "schedule_packed":
      return "⚠️";
    case "insufficient_duration":
      return "⏳";
    case "context_mismatch":
      return "🌙";
    case "hotel_placement":
      return "🏨";
    case "day_overload":
      return "📈";
    case "day_underload":
      return "📉";
    case "duplicate":
      return "🔁";
    default:
      return "⚠️";
  }
}

export default function ScheduleChangeConfirmModal({
  pendingChange,
  onConfirm,
  onCancel,
}: ScheduleChangeConfirmModalProps) {
  // Đóng modal khi bấm phím Escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onCancel();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onCancel]);

  const {
    activityTitle,
    type,
    dayIndex,
    fromDayIndex,
    toDayIndex,
    fromIndex,
    toIndex,
    oldDistanceKm,
    newDistanceKm,
    oldTravelMinutes,
    newTravelMinutes,
    issues,
  } = pendingChange;

  const diffDistance = Math.round((newDistanceKm - oldDistanceKm) * 10) / 10;
  const pctDistance =
    oldDistanceKm > 0 ? Math.round((diffDistance / oldDistanceKm) * 100) : 0;
  const diffTime = newTravelMinutes - oldTravelMinutes;

  const hasDistanceMetric = oldDistanceKm > 0 || newDistanceKm > 0;
  const hasTimeMetric = oldTravelMinutes > 0 || newTravelMinutes > 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-schedule-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs animate-fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onCancel();
        }
      }}
    >
      <div className="relative w-full max-w-lg rounded-2xl border border-amber-200 bg-white p-5 shadow-2xl animate-scale-up sm:p-6">
        {/* Nút X đóng góc phải */}
        <button
          type="button"
          onClick={onCancel}
          aria-label="Đóng"
          className="absolute right-4 top-4 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors"
        >
          <span className="text-lg leading-none font-bold">✕</span>
        </button>

        {/* Header với Icon cảnh báo */}
        <div className="flex items-start gap-3.5 mb-4">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700 shadow-2xs">
            <IconAlert size={22} />
          </span>
          <div>
            <h3
              id="confirm-schedule-title"
              className="text-base font-bold text-slate-900 leading-snug"
            >
              Xác nhận điều chỉnh lịch trình
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Phát hiện một số thay đổi có thể khiến lịch trình chưa hợp lý.
            </p>
          </div>
        </div>

        {/* Thông tin thao tác kéo thả vừa thực hiện */}
        <div className="mb-4 rounded-xl border border-slate-200 bg-slate-50/80 p-3 text-xs text-slate-700">
          <div className="flex items-center gap-1.5 font-semibold text-slate-900 mb-1">
            <span className="text-brand-600">📍</span>
            <span>Địa điểm:</span>
            <span className="text-brand-700 font-bold underline decoration-brand-300">
              {activityTitle}
            </span>
          </div>
          <div className="flex items-center gap-2 text-slate-600 text-[11px]">
            {type === "intra-day" ? (
              <span>
                Thay đổi thứ tự Ngày <strong>{dayIndex}</strong>: từ vị trí{" "}
                <span className="font-semibold text-slate-800">#{fromIndex + 1}</span>{" "}
                ➔{" "}
                <span className="font-semibold text-slate-800">#{toIndex + 1}</span>
              </span>
            ) : (
              <span>
                Chuyển từ{" "}
                <strong className="text-slate-900">Ngày {fromDayIndex}</strong> (vị trí #{fromIndex + 1}){" "}
                ➔{" "}
                <strong className="text-slate-900">Ngày {toDayIndex}</strong> (vị trí #{toIndex + 1})
              </span>
            )}
          </div>
        </div>

        {/* Thẻ so sánh Quãng đường & Thời gian di chuyển (nếu có dữ liệu) */}
        {(hasDistanceMetric || hasTimeMetric) && (
          <div className="mb-4 grid grid-cols-2 gap-2.5">
            {hasDistanceMetric && (
              <div
                className={`rounded-xl border p-2.5 text-xs ${
                  diffDistance > 0
                    ? "border-amber-200/80 bg-amber-50/50"
                    : "border-emerald-200/80 bg-emerald-50/50"
                }`}
              >
                <div
                  className={`flex items-center justify-between text-[11px] font-semibold mb-1 ${
                    diffDistance > 0 ? "text-amber-900" : "text-emerald-900"
                  }`}
                >
                  <span className="flex items-center gap-1">
                    <IconRoute
                      size={12}
                      className={diffDistance > 0 ? "text-amber-700" : "text-emerald-700"}
                    />{" "}
                    Quãng đường
                  </span>
                  {diffDistance > 0 ? (
                    <span className="rounded bg-amber-200/80 px-1 py-0.2 text-[10px] font-bold text-amber-900">
                      +{diffDistance} km ({pctDistance > 0 ? `+${pctDistance}%` : ""})
                    </span>
                  ) : diffDistance < 0 ? (
                    <span className="rounded bg-emerald-200/80 px-1 py-0.2 text-[10px] font-bold text-emerald-800">
                      {diffDistance} km ({pctDistance}%)
                    </span>
                  ) : null}
                </div>
                <div className="flex items-baseline gap-1.5">
                  <span className="font-mono text-slate-500 line-through text-[11px]">
                    {oldDistanceKm} km
                  </span>
                  <span className="text-slate-400">➔</span>
                  <span
                    className={`font-mono text-xs font-bold ${
                      diffDistance > 0 ? "text-amber-900 font-extrabold" : "text-emerald-700"
                    }`}
                  >
                    {newDistanceKm} km
                  </span>
                </div>
              </div>
            )}

            {hasTimeMetric && (
              <div
                className={`rounded-xl border p-2.5 text-xs ${
                  diffTime > 0
                    ? "border-amber-200/80 bg-amber-50/50"
                    : "border-emerald-200/80 bg-emerald-50/50"
                }`}
              >
                <div
                  className={`flex items-center justify-between text-[11px] font-semibold mb-1 ${
                    diffTime > 0 ? "text-amber-900" : "text-emerald-900"
                  }`}
                >
                  <span className="flex items-center gap-1">
                    <IconClock
                      size={12}
                      className={diffTime > 0 ? "text-amber-700" : "text-emerald-700"}
                    />{" "}
                    Thời gian đi
                  </span>
                  {diffTime > 0 ? (
                    <span className="rounded bg-amber-200/80 px-1 py-0.2 text-[10px] font-bold text-amber-900">
                      +{diffTime}p
                    </span>
                  ) : diffTime < 0 ? (
                    <span className="rounded bg-emerald-200/80 px-1 py-0.2 text-[10px] font-bold text-emerald-800">
                      {diffTime}p
                    </span>
                  ) : null}
                </div>
                <div className="flex items-baseline gap-1.5">
                  <span className="font-mono text-slate-500 line-through text-[11px]">
                    ~{oldTravelMinutes}p
                  </span>
                  <span className="text-slate-400">➔</span>
                  <span
                    className={`font-mono text-xs font-bold ${
                      diffTime > 0 ? "text-amber-900 font-extrabold" : "text-emerald-700"
                    }`}
                  >
                    ~{newTravelMinutes}p
                  </span>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Danh sách các điểm bất hợp lý phát hiện */}
        <div className="mb-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-slate-800 uppercase tracking-wider">
              Chi tiết cảnh báo ({issues.length})
            </span>
            <span className="text-[11px] text-amber-800 font-medium">
              Vui lòng xem xét trước khi xác nhận
            </span>
          </div>

          <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
            {issues.map((issue, index) => {
              const isError = issue.severity === "error";
              return (
                <div
                  key={index}
                  className={`flex items-start gap-2.5 rounded-xl border p-2.5 text-xs transition-colors ${
                    isError
                      ? "border-rose-200 bg-rose-50/80 text-rose-950"
                      : "border-amber-200 bg-amber-50/70 text-amber-950"
                  }`}
                >
                  <span className="text-sm shrink-0 mt-0.5">
                    {getIssueIcon(issue.type)}
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-1 mb-0.5">
                      <h4
                        className={`font-semibold text-xs ${
                          isError ? "text-rose-900 font-bold" : "text-amber-950 font-bold"
                        }`}
                      >
                        {issue.title}
                      </h4>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-semibold shrink-0 ${
                          isError
                            ? "bg-rose-200 text-rose-900"
                            : "bg-amber-200 text-amber-900"
                        }`}
                      >
                        {isError ? "Đóng cửa" : "Cảnh báo"}
                      </span>
                    </div>
                    <p
                      className={`text-[11px] leading-relaxed ${
                        isError ? "text-rose-800" : "text-amber-900/90"
                      }`}
                    >
                      {issue.message}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Lời khuyên */}
        <p className="mb-5 rounded-lg bg-slate-100/90 px-3 py-2 text-[11px] text-slate-600 leading-relaxed">
          💡 <strong>Gợi ý:</strong> Bạn có thể chọn <strong>Hủy</strong> để giữ nguyên lịch trình tối ưu của AI, hoặc bấm <strong>Vẫn áp dụng</strong> nếu thứ tự này phù hợp với kế hoạch riêng của bạn.
        </p>

        {/* Nút hành động */}
        <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors shadow-2xs"
          >
            Hủy thay đổi
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold text-white hover:bg-amber-700 transition-colors shadow-sm active:scale-95"
          >
            <IconCheck size={14} />
            Vẫn áp dụng thay đổi
          </button>
        </div>
      </div>
    </div>
  );
}
