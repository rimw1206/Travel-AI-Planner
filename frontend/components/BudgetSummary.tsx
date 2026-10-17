import { useState } from "react";
import type { BudgetSummary as BudgetSummaryData, AccommodationInfo } from "../lib/types";
import { formatVND, formatVndCompact } from "../lib/format";
import { IconWallet, IconAlert, IconCheck, IconUsers, IconBed, IconFood, IconEdit } from "./Icons";

export interface BudgetSummaryProps {
  data: BudgetSummaryData;
  /** Số người — hiển thị chi phí/nếu có dữ liệu. */
  people?: number;
  /** Số ngày, tính phụ phí trên đêm nếu có. */
  days?: number;
  hotelCost?: number;
  activitiesCost?: number;
  accommodation?: AccommodationInfo | null;
  onUpdateBudget?: (newBudgetVnd: number) => void;
}

/**
 * Thẻ tóm tắt ngân sách: 3 số liệu chính + tiến độ + hiển thị tiền rõ ràng trên thanh + cho phép tự chỉnh budget.
 */
export default function BudgetSummary({
  data,
  people,
  days,
  hotelCost,
  activitiesCost,
  accommodation,
  onUpdateBudget,
}: BudgetSummaryProps) {
  if (!data) return null;

  const { totalBudgetVnd, estimatedTotalCostVnd, isOverBudget, overBudgetByVnd, status } =
    data;
  const isIncomplete = status === "incomplete";

  const [isEditingBudget, setIsEditingBudget] = useState(false);
  const [customBudgetValue, setCustomBudgetValue] = useState<number>(totalBudgetVnd || 3000000);

  const usagePercentage =
    totalBudgetVnd > 0 && !isIncomplete ? (estimatedTotalCostVnd / totalBudgetVnd) * 100 : 0;
  const barWidth = Math.min(Math.max(usagePercentage, 0), 100);
  const remaining = totalBudgetVnd - estimatedTotalCostVnd;

  // Ngưỡng màu: xanh ≤ 85%, cam ≤ 100%, đỏ khi vượt
  const tone = isIncomplete
    ? "warn"
    : isOverBudget
      ? "over"
      : usagePercentage > 85
        ? "warn"
        : "ok";

  const TONE = {
    ok: {
      bar: "bg-emerald-500",
      chip: "bg-emerald-50 text-emerald-700 border-emerald-200",
      Icon: IconCheck,
      label: "Trong ngân sách",
    },
    warn: {
      bar: "bg-amber-500",
      chip: "bg-amber-50 text-amber-700 border-amber-200",
      Icon: IconAlert,
      label: isIncomplete ? "Chưa thể xác nhận" : "Sắp chạm ngân sách",
    },
    over: {
      bar: "bg-rose-500",
      chip: "bg-rose-50 text-rose-700 border-rose-200",
      Icon: IconAlert,
      label: "Vượt ngân sách",
    },
  }[tone];

  const TONE_ICON = TONE.Icon;

  const handleSaveBudget = () => {
    if (customBudgetValue > 0 && onUpdateBudget) {
      onUpdateBudget(customBudgetValue);
    }
    setIsEditingBudget(false);
  };

  return (
    <section
      aria-labelledby="budget-heading"
      className="card overflow-hidden"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/70 px-5 py-4">
        <h3
          id="budget-heading"
          className="flex items-center gap-2.5 text-[15px] font-semibold text-slate-900"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-brand-600 ring-1 ring-slate-200">
            <IconWallet size={17} />
          </span>
          Tóm tắt ngân sách
        </h3>

        <div className="flex items-center gap-2">
          {onUpdateBudget && (
            <button
              onClick={() => {
                setCustomBudgetValue(totalBudgetVnd || 3000000);
                setIsEditingBudget(!isEditingBudget);
              }}
              className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:border-brand-300 hover:text-brand-600 shadow-xs transition-colors"
              title="Tự điều chỉnh ngân sách theo nhu cầu"
            >
              <IconEdit size={13} />
              {isEditingBudget ? "Đóng" : "Tự chỉnh ngân sách"}
            </button>
          )}

          <span
            className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${TONE.chip}`}
          >
            <TONE_ICON size={13} />
            {TONE.label}{!isIncomplete ? ` · ${usagePercentage.toFixed(1)}%` : ""}
          </span>
        </div>
      </div>

      <div className="p-5">
        {/* Form tự chỉnh ngân sách */}
        {isEditingBudget && (
          <div className="mb-5 rounded-xl border border-brand-200 bg-brand-50/60 p-4 animate-fade-up">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold uppercase tracking-wider text-brand-900">
                Đặt lại ngân sách dự kiến của bạn (VND):
              </label>
              <span className="text-xs font-semibold text-brand-700">
                {formatVND(customBudgetValue)}
              </span>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <input
                type="number"
                step={100000}
                min={500000}
                value={customBudgetValue}
                onChange={(e) => setCustomBudgetValue(Number(e.target.value) || 0)}
                className="w-48 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
              />

              <div className="flex flex-wrap gap-1.5">
                {[1000000, 2000000, 3000000, 5000000, 10000000].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setCustomBudgetValue(preset)}
                    className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
                  >
                    {preset / 1000000} triệu
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={handleSaveBudget}
                className="ml-auto rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700"
              >
                Áp dụng
              </button>
            </div>
          </div>
        )}

        {isIncomplete && accommodation?.conflictReason && (
          <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/80 p-3.5 text-xs text-amber-800">
            <IconAlert size={16} className="mt-0.5 shrink-0 text-amber-600" />
            <div>
              <p className="font-semibold text-amber-900">Chi phí lưu trú chưa thể tính toán</p>
              <p className="mt-0.5 text-amber-700">{accommodation.conflictReason}</p>
            </div>
          </div>
        )}

        {/* 3 thẻ số liệu trực quan */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Chi phí ước tính
            </p>
            <p className="mt-1 text-lg font-bold tracking-tight text-slate-900 tabular-nums">
              {formatVND(estimatedTotalCostVnd)}
            </p>
            <p className="text-[11px] text-slate-500">
              {days ? `${days} ngày` : "Cả chuyến"} · {people ? `${people} người` : ""}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Hạn mức ngân sách
            </p>
            <p className="mt-1 text-lg font-bold tracking-tight text-brand-700 tabular-nums">
              {formatVND(totalBudgetVnd)}
            </p>
            <p className="text-[11px] text-slate-500">
              {usagePercentage > 0 ? `Đã dùng ${usagePercentage.toFixed(1)}%` : "Tự do điều chỉnh"}
            </p>
          </div>

          <div
            className={`rounded-xl border p-3.5 shadow-xs ${
              isOverBudget
                ? "border-rose-200 bg-rose-50/70"
                : "border-slate-200 bg-white"
            }`}
          >
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {isOverBudget ? "Vượt ngân sách" : "Còn lại trong hạn mức"}
            </p>
            <p
              className={`mt-1 text-lg font-bold tracking-tight tabular-nums ${
                isOverBudget ? "text-rose-700" : "text-emerald-600"
              }`}
            >
              {formatVND(isOverBudget ? overBudgetByVnd : remaining)}
            </p>
            <p className="text-[11px] text-slate-500">
              {isOverBudget ? "Cần cân đối bớt chi phí" : "Sẵn sàng cho chi tiêu"}
            </p>
          </div>
        </div>

        {/* Thanh tiến độ có hiển thị tiền rõ ràng trên thanh */}
        <div className="mt-5">
          <div className="mb-2 flex items-center justify-between text-xs font-medium">
            <span className="flex items-center gap-1.5 text-slate-700">
              <span>Đã chi:</span>
              <strong className="text-slate-900 font-bold tabular-nums">
                {formatVND(estimatedTotalCostVnd)}
              </strong>
            </span>
            <span className="flex items-center gap-1.5 text-slate-500">
              <span>Hạn mức:</span>
              <strong className="text-brand-700 font-bold tabular-nums">
                {formatVND(totalBudgetVnd)}
              </strong>
            </span>
          </div>

          <div
            className="relative h-3 w-full overflow-hidden rounded-full bg-slate-200"
            role="progressbar"
            aria-valuenow={Math.round(usagePercentage)}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Mức sử dụng ngân sách"
          >
            <div
              className={`h-full rounded-full transition-all duration-700 ease-out ${TONE.bar}`}
              style={{ width: `${barWidth}%` }}
            />
          </div>

          <div className="mt-2 flex justify-between text-[11px] tabular-nums text-slate-500">
            <span>0 ₫</span>
            <span className="font-semibold text-slate-600">
              {remaining >= 0
                ? `Còn lại ${formatVND(remaining)} (${(100 - usagePercentage).toFixed(1)}%)`
                : `Vượt ${formatVND(Math.abs(remaining))}`}
            </span>
            <span>{formatVND(totalBudgetVnd)}</span>
          </div>
        </div>

        {/* Phân bổ chi tiết: Hoạt động & Khách sạn */}
        {(hotelCost != null || activitiesCost != null) && (
          <div className="mt-4 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2.5">
              <span>Cơ cấu chi phí dự kiến</span>
              {hotelCost != null && estimatedTotalCostVnd > 0 && (
                <span className="font-normal lowercase text-[11px] text-slate-400">
                  {Math.round((hotelCost / estimatedTotalCostVnd) * 100)}% phòng · {Math.round(((activitiesCost ?? (estimatedTotalCostVnd - hotelCost)) / estimatedTotalCostVnd) * 100)}% trải nghiệm
                </span>
              )}
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-white p-3 shadow-xs">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-7 w-7 items-center justify-center rounded-md bg-amber-50 text-amber-600 ring-1 ring-amber-200">
                    <IconFood size={14} />
                  </span>
                  <div>
                    <span className="text-xs font-semibold text-slate-800">Ăn uống & Tham quan</span>
                    <p className="text-[11px] text-slate-400">
                      Tất cả các điểm trong {days ? `${days} ngày` : "chuyến đi"}
                    </p>
                  </div>
                </div>
                <span className="text-sm font-bold text-slate-900 tabular-nums">
                  {formatVND(activitiesCost ?? (estimatedTotalCostVnd - (hotelCost || 0)))}
                </span>
              </div>

              {hotelCost != null && hotelCost > 0 && (
                <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-white p-3 shadow-xs">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-7 w-7 items-center justify-center rounded-md bg-blue-50 text-blue-600 ring-1 ring-blue-200">
                      <IconBed size={14} />
                    </span>
                    <div>
                      <span className="text-xs font-semibold text-slate-800">Phòng khách sạn</span>
                      <p className="text-[11px] text-slate-400">
                        {accommodation?.nights ? `${accommodation.nights} đêm` : "Lưu trú"}
                        {accommodation?.hotel?.name ? ` · ${accommodation.hotel.name}` : ""}
                      </p>
                    </div>
                  </div>
                  <span className="text-sm font-bold text-slate-900 tabular-nums">
                    {formatVND(hotelCost)}
                  </span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Phụ phí theo người / ngày */}
        {(people || days) && estimatedTotalCostVnd > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl bg-slate-50 px-4 py-3 text-xs text-slate-600">
            <span className="flex items-center gap-1.5">
              <span className="font-medium text-slate-900">
                {formatVndCompact(Math.round(estimatedTotalCostVnd / (days || 1)))}
              </span>
              /ngày
            </span>
            {people ? (
              <span className="flex items-center gap-1.5">
                <IconUsers size={13} />
                <span className="font-medium text-slate-900">
                  {formatVndCompact(Math.round(estimatedTotalCostVnd / people))}
                </span>
                /người
              </span>
            ) : null}
            <span className="text-slate-400">
              Ước tính tham khảo, chưa gồm chi phí phát sinh
            </span>
          </div>
        )}

        {/* Cảnh báo vượt ngân sách */}
        {isOverBudget && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4"
          >
            <span className="mt-0.5 text-rose-500">
              <IconAlert size={18} />
            </span>
            <div>
              <p className="text-sm font-semibold text-rose-900">
                Vượt ngân sách {formatVND(overBudgetByVnd)}
              </p>
              <p className="mt-1 text-sm leading-relaxed text-rose-700">
                Hãy yêu cầu trợ lý AI bớt hoạt động có giá trị/chi phí thấp nhất
                hoặc nâng ngân sách — hệ thống giữ nguyên lưu trú, bữa ăn và tối
                thiểu một hoạt động mỗi ngày.
              </p>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
