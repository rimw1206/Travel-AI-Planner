"use client";

import React from "react";

// ──────────────────────────────────────────────────────────────────────────────
// Kiểu dữ liệu step SSE (khớp với backend ProgressStep)
// ──────────────────────────────────────────────────────────────────────────────
export interface StreamStep {
  step: "intent" | "pool" | "planning" | "repair" | "route" | "saving" | "done";
  message: string;
  done: boolean;
  doneMs?: number;
  // pool extra
  hotels?: number;
  dining?: number;
  attractions?: number;
  // repair extra
  filled?: number;
  skipped?: number;
  // route extra
  totalKm?: number;
}

// Thứ tự các bước pipeline (luôn hiển thị đủ 6 bước)
const STEP_ORDER: StreamStep["step"][] = [
  "intent",
  "pool",
  "planning",
  "repair",
  "route",
  "saving",
];

const STEP_LABELS: Record<string, string> = {
  intent:   "Phân tích yêu cầu",
  pool:     "Truy xuất địa điểm",
  planning: "Lên lịch trình AI",
  repair:   "Kiểm tra & sửa lỗi",
  route:    "Tối ưu tuyến đường",
  saving:   "Lưu kết quả",
};

// ──────────────────────────────────────────────────────────────────────────────
// Icons
// ──────────────────────────────────────────────────────────────────────────────
function SpinnerIcon({ className }: { className?: string }) {
  return (
    <svg
      className={`animate-spin ${className ?? ""}`}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden
    >
      <circle
        className="opacity-25"
        cx="12" cy="12" r="10"
        stroke="currentColor" strokeWidth="4"
      />
      <path
        className="opacity-75"
        fill="currentColor"
        d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
      />
    </svg>
  );
}

function CheckIcon({ className }: { className?: string }) {
  return (
    <svg className={className ?? ""} viewBox="0 0 20 20" fill="currentColor" aria-hidden>
      <path
        fillRule="evenodd"
        d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
        clipRule="evenodd"
      />
    </svg>
  );
}

function DotIcon({ className }: { className?: string }) {
  return (
    <svg className={className ?? ""} viewBox="0 0 20 20" fill="currentColor" aria-hidden>
      <circle cx="10" cy="10" r="4" />
    </svg>
  );
}

// ──────────────────────────────────────────────────────────────────────────────
// Sub-label cho từng step
// ──────────────────────────────────────────────────────────────────────────────
function stepSubLabel(step: StreamStep): string | null {
  if (!step.done) return null;
  if (step.step === "pool" && step.hotels !== undefined) {
    return `${step.hotels} khách sạn · ${step.dining} nhà hàng · ${step.attractions} điểm tham quan`;
  }
  if (step.step === "repair" && step.filled !== undefined) {
    return `Điền bổ sung ${step.filled} slot · Bỏ qua ${step.skipped}`;
  }
  if (step.step === "route" && step.totalKm !== undefined) {
    return `Tổng quãng đường ≈ ${step.totalKm.toFixed(1)} km`;
  }
  if (step.doneMs !== undefined) {
    return `${(step.doneMs / 1000).toFixed(1)}s`;
  }
  return null;
}

// ──────────────────────────────────────────────────────────────────────────────
// Component chính
// ──────────────────────────────────────────────────────────────────────────────
export default function StreamProgress({ steps }: { steps: StreamStep[] }) {
  const stepMap = new Map<string, StreamStep>(steps.map((s) => [s.step, s]));

  // Vị trí lớn nhất của một bước đã hoàn thành
  const maxDoneIdx = Math.max(
    -1,
    ...STEP_ORDER.map((k, i) => {
      const s = stepMap.get(k);
      return s?.done || s?.message?.includes("✅") ? i : -1;
    })
  );

  // Bước hiện tại đang chạy (chưa done và nằm sau các bước đã hoàn tất)
  const currentActiveIndex = STEP_ORDER.findIndex(
    (k, idx) =>
      stepMap.has(k) &&
      !stepMap.get(k)!.done &&
      !stepMap.get(k)!.message?.includes("✅") &&
      idx > maxDoneIdx
  );

  return (
    <section className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
      <div className="card animate-fade-up p-6 sm:p-8 shadow-sm border border-slate-200">
        {/* Header */}
        <div className="flex items-center gap-3 mb-6">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600 ring-4 ring-brand-50/50 shrink-0">
            <SpinnerIcon className="h-5 w-5 text-brand-600" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">Đang tạo lịch trình…</h2>
            <p className="text-xs text-slate-500 mt-0.5">AI đang xử lý từng bước pipeline</p>
          </div>
        </div>

        {/* Steps */}
        <ol className="relative space-y-0">
          {STEP_ORDER.map((key, idx) => {
            const stepData = stepMap.get(key);
            // Một bước được tính là hoàn thành nếu có cờ done, thông điệp có checkmark hoàn tất, hoặc bất kỳ bước tiếp theo nào đã hoàn thành
            const isDone =
              stepData?.done === true ||
              Boolean(stepData?.message?.includes("✅")) ||
              (Boolean(stepData) && idx < maxDoneIdx);
            const isActive = !isDone && idx === currentActiveIndex;
            const isPending = !isDone && !isActive;
            const subLabel = stepData ? stepSubLabel(stepData) : null;
            const msg = stepData?.message ?? STEP_LABELS[key];

            return (
              <li key={key} className="flex gap-4 pb-5 last:pb-0 relative">
                {/* Vertical connector line */}
                {idx < STEP_ORDER.length - 1 && (
                  <div
                    className={`absolute left-[15px] top-[30px] w-0.5 h-[calc(100%-14px)] transition-colors duration-500 ${
                      isDone ? "bg-emerald-400" : "bg-slate-200"
                    }`}
                  />
                )}

                {/* Icon */}
                <div className="shrink-0 mt-0.5">
                  {isDone ? (
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 ring-2 ring-emerald-100">
                      <CheckIcon className="h-4 w-4" />
                    </span>
                  ) : isActive ? (
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-100 text-brand-600 ring-2 ring-brand-100">
                      <SpinnerIcon className="h-4 w-4" />
                    </span>
                  ) : (
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                      <DotIcon className="h-3 w-3" />
                    </span>
                  )}
                </div>

                {/* Content */}
                <div className="flex-1 min-w-0 pt-1">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span
                      className={`text-sm font-semibold ${
                        isDone
                          ? "text-emerald-700"
                          : isActive
                          ? "text-brand-700"
                          : "text-slate-400"
                      }`}
                    >
                      {STEP_LABELS[key]}
                    </span>
                    {isDone && stepData?.doneMs !== undefined && (
                      <span className="text-xs text-slate-400 tabular-nums">
                        {(stepData.doneMs / 1000).toFixed(1)}s
                      </span>
                    )}
                  </div>

                  {/* Message */}
                  {(isDone || isActive) && (
                    <p
                      className={`mt-0.5 text-xs leading-relaxed ${
                        isDone ? "text-slate-500" : "text-brand-600"
                      }`}
                    >
                      {msg}
                    </p>
                  )}

                  {/* Sub-label (pool stats, route km, …) */}
                  {subLabel && subLabel !== `${((stepData?.doneMs ?? 0) / 1000).toFixed(1)}s` && (
                    <p className="mt-1 text-xs text-slate-400">{subLabel}</p>
                  )}
                </div>
              </li>
            );
          })}
        </ol>

        {/* Footer hint */}
        <p className="mt-5 text-center text-xs text-slate-400">
          Quá trình này thường mất 15–40 giây tùy độ phức tạp
        </p>
      </div>
    </section>
  );
}
