import type { BudgetSummary as BudgetSummaryData } from "../lib/types";
import { formatVND, formatVndCompact } from "../lib/format";
import { IconWallet, IconAlert, IconCheck, IconUsers } from "./Icons";

export interface BudgetSummaryProps {
  data: BudgetSummaryData;
  /** Số người — hiển thị chi phí/nếu có dữ liệu. */
  people?: number;
  /** Số ngày, tính phụ phí trên đêm nếu có. */
  days?: number;
}

/**
 * Thẻ tóm tắt ngân sách: 3 số liệu chính + tiến độ + cảnh báo vượt ngân sách.
 * Giữ nguyên interface cũ `{ totalBudgetVnd, estimatedTotalCostVnd, isOverBudget, overBudgetByVnd }`
 * nên trang chủ / trang chia sẻ không cần đổi cách gọi.
 */
export default function BudgetSummary({ data, people, days }: BudgetSummaryProps) {
  if (!data) return null;

  const { totalBudgetVnd, estimatedTotalCostVnd, isOverBudget, overBudgetByVnd } =
    data;

  const usagePercentage =
    totalBudgetVnd > 0 ? (estimatedTotalCostVnd / totalBudgetVnd) * 100 : 0;
  const barWidth = Math.min(Math.max(usagePercentage, 0), 100);
  const remaining = totalBudgetVnd - estimatedTotalCostVnd;

  // Ngưỡng màu: xanh ≤ 85%, cam ≤ 100%, đỏ khi vượt
  const tone = isOverBudget ? "over" : usagePercentage > 85 ? "warn" : "ok";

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
      label: "Sắp chạm ngân sách",
    },
    over: {
      bar: "bg-rose-500",
      chip: "bg-rose-50 text-rose-700 border-rose-200",
      Icon: IconAlert,
      label: "Vượt ngân sách",
    },
  }[tone];

  const TONE_ICON = TONE.Icon;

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

        <span
          className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${TONE.chip}`}
        >
          <TONE_ICON size={13} />
          {TONE.label} · {usagePercentage.toFixed(1)}%
        </span>
      </div>

      <div className="p-5">
        {/* 3 số liệu */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="eyebrow text-slate-400">Ngân sách</p>
            <p className="mt-1.5 text-xl font-bold tracking-tight text-slate-900">
              {formatVND(totalBudgetVnd)}
            </p>
          </div>

          <div
            className={`rounded-xl border p-4 ${
              isOverBudget
                ? "border-rose-200 bg-rose-50"
                : "border-slate-200 bg-white"
            }`}
          >
            <p className="eyebrow text-slate-400">Chi phí ước tính</p>
            <p
              className={`mt-1.5 text-xl font-bold tracking-tight ${
                isOverBudget ? "text-rose-700" : "text-slate-900"
              }`}
            >
              {formatVND(estimatedTotalCostVnd)}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="eyebrow text-slate-400">
              {isOverBudget ? "Vượt quá" : "Còn lại"}
            </p>
            <p
              className={`mt-1.5 text-xl font-bold tracking-tight ${
                isOverBudget ? "text-rose-700" : "text-emerald-600"
              }`}
            >
              {formatVND(isOverBudget ? overBudgetByVnd : remaining)}
            </p>
          </div>
        </div>

        {/* Thanh tiến độ */}
        <div className="mt-5">
          <div
            className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200"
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
          <div className="mt-2 flex justify-between text-xs tabular-nums text-slate-500">
            <span>0 ₫</span>
            <span className="font-medium text-slate-700">
              {formatVND(totalBudgetVnd)}
            </span>
          </div>
        </div>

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
