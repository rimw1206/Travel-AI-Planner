"use client";

import { useState } from "react";
import {
  IconSettings,
  IconShield,
  IconWallet,
  IconCheck,
  IconAlert,
} from "../../../components/Icons";
import { MOCK_SETTINGS } from "../../../lib/mockAdmin";
import { formatVND } from "../../../lib/format";

/**
 * Cấu hình hệ thống — /admin/settings
 *
 * Các giá trị này khớp:
 *  - `budgetSplit` → mục 4.3 architecture.md (phân bổ ngân sách theo hạng mục)
 *  - `weights` → DEFAULT_WEIGHTS của RecommendationEngine (recommendationEngine.ts)
 *  - `priceFreshnessDays` → mục 8 "Hướng mở rộng" (cache/freshness priceUpdatedAt)
 *
 * CHƯA HỖ TRỢ LƯU: schema Prisma không có model `Setting` và backend chưa có
 * endpoint ghi cấu hình, nên form này chỉ sửa được state trong trình duyệt.
 * Giá trị scoring thật nằm ở preset của RecommendationEngine
 * (`GET /api/planner/presets` — Tiết kiệm / Ẩm thực / Khám phá / Cân bằng).
 */
export default function AdminSettingsPage() {
  const [settings, setSettings] = useState(MOCK_SETTINGS);
  const [notice, setNotice] = useState<string | null>(null);

  function flash(msg: string) {
    setNotice(msg);
    setTimeout(() => setNotice(null), 3000);
  }

  function setBudget<K extends keyof typeof MOCK_SETTINGS.budgetSplit>(
    key: K,
    value: number,
  ) {
    setSettings((s) => ({
      ...s,
      budgetSplit: { ...s.budgetSplit, [key]: value },
    }));
  }

  function setWeight<K extends keyof typeof MOCK_SETTINGS.weights>(
    key: K,
    value: number,
  ) {
    setSettings((s) => ({ ...s, weights: { ...s.weights, [key]: value } }));
  }

  const splitTotal = Object.values(settings.budgetSplit).reduce((a, b) => a + b, 0);
  const weightTotal = Object.values(settings.weights).reduce((a, b) => a + b, 0);

  const SPLIT_LABEL: Record<string, string> = {
    hotel: "Lưu trú (HOTEL)",
    restaurant: "Ăn uống (RESTAURANT)",
    attraction: "Tham quan (ATTRACTION)",
    activity: "Hoạt động (ACTIVITY)",
  };

  const WEIGHT_LABEL: Record<string, string> = {
    cost: "Chi phí (cost)",
    food: "Ẩm thực (food)",
    shopping: "Mua sắm (shopping)",
    entertainment: "Giải trí (entertainment)",
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow text-brand-600">Hệ thống</p>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900">
            Cấu hình
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Tham số mặc định cho planner &amp; recommendation engine
          </p>
        </div>

        <button
          onClick={() =>
            flash(
              "Không thể lưu: backend chưa có API/bảng lưu cấu hình. Thay đổi chỉ có tác dụng trong phiên trình duyệt này.",
            )
          }
          className="btn btn-primary"
        >
          <IconCheck size={16} />
          Lưu cấu hình
        </button>
      </div>

      {/* Cảnh báo chưa hỗ trợ — nói thật thay vì "đã lưu" giả */}
      <div
        role="note"
        className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3"
      >
        <span className="mt-0.5 shrink-0 text-amber-600">
          <IconAlert size={16} />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-amber-900">
            Trang cấu hình chưa có API lưu (chưa hỗ trợ)
          </p>
          <p className="mt-0.5 text-[13px] leading-relaxed text-amber-800">
            Schema Prisma không có model{" "}
            <code className="rounded bg-white/70 px-1 py-0.5 font-mono text-[11px]">
              Setting
            </code>{" "}
            và backend chưa có endpoint ghi cấu hình. Các thay đổi bên dưới chỉ
            giữ trong phiên trình duyệt và sẽ mất khi tải lại trang. Trọng số
            scoring đang dùng thật là các preset ở{" "}
            <code className="rounded bg-white/70 px-1 py-0.5 font-mono text-[11px]">
              GET /api/planner/presets
            </code>
            .
          </p>
        </div>
      </div>

      {notice && (
        <p
          role="status"
          className="flex items-center gap-2 rounded-lg border border-brand-200 bg-brand-50 px-4 py-2.5 text-sm text-brand-800"
        >
          <IconShield size={15} />
          {notice}
        </p>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* ---- Mặc định trip ---- */}
        <section className="card overflow-hidden" aria-labelledby="trip-default-h">
          <div className="border-b border-slate-100 bg-slate-50/70 px-5 py-4">
            <h2
              id="trip-default-h"
              className="flex items-center gap-2 text-[15px] font-semibold text-slate-900"
            >
              <span className="text-brand-600">
                <IconSettings size={16} />
              </span>
              Mặc định khi tạo lịch trình
            </h2>
          </div>

          <div className="space-y-4 p-5">
            <NumberField
              label="Ngân sách mặc định"
              value={settings.defaultBudgetVnd}
              suffix="₫"
              step={100_000}
              onChange={(v) => setSettings((s) => ({ ...s, defaultBudgetVnd: v }))}
              hint={`Hiện ${formatVND(settings.defaultBudgetVnd)}`}
            />
            <NumberField
              label="Số ngày mặc định"
              value={settings.defaultDays}
              onChange={(v) => setSettings((s) => ({ ...s, defaultDays: v }))}
            />
            <NumberField
              label="Số người mặc định"
              value={settings.defaultPeople}
              onChange={(v) => setSettings((s) => ({ ...s, defaultPeople: v }))}
            />
            <NumberField
              label="Số ngày tối đa"
              value={settings.maxDays}
              onChange={(v) => setSettings((s) => ({ ...s, maxDays: v }))}
              hint="Giới hạn để tránh prompt quá dài"
            />
            <NumberField
              label="Thời hạn xác minh giá"
              value={settings.priceFreshnessDays}
              suffix="ngày"
              onChange={(v) =>
                setSettings((s) => ({ ...s, priceFreshnessDays: v }))
              }
              hint="Verify lại nếu priceUpdatedAt quá hạn — architecture.md mục 8"
            />
          </div>
        </section>

        {/* ---- Phân bổ ngân sách ---- */}
        <section className="card overflow-hidden" aria-labelledby="split-h">
          <div className="border-b border-slate-100 bg-slate-50/70 px-5 py-4">
            <h2
              id="split-h"
              className="flex items-center gap-2 text-[15px] font-semibold text-slate-900"
            >
              <span className="text-brand-600">
                <IconWallet size={16} />
              </span>
              Phân bổ ngân sách theo hạng mục
            </h2>
          </div>

          <div className="p-5">
            <p className="text-[13px] leading-relaxed text-slate-600">
              Tỉ lệ phân bổ tổng ngân sách cho từng hạng mục — khớp mục 4.3
              trong architecture.md.
            </p>

            <div className="mt-4 space-y-4">
              {(Object.keys(settings.budgetSplit) as Array<
                keyof typeof MOCK_SETTINGS.budgetSplit
              >).map((key) => (
                <div key={key}>
                  <div className="flex items-center justify-between text-sm">
                    <label htmlFor={`split-${key}`} className="font-medium text-slate-700">
                      {SPLIT_LABEL[key]}
                    </label>
                    <span className="tabular-nums font-semibold text-slate-900">
                      {settings.budgetSplit[key]}%
                    </span>
                  </div>
                  <input
                    id={`split-${key}`}
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={settings.budgetSplit[key]}
                    onChange={(e) => setBudget(key, Number(e.target.value))}
                    className="mt-1.5 w-full accent-brand-600"
                  />
                </div>
              ))}
            </div>

            {/* Tổng */}
            <div
              className={`mt-5 flex items-center justify-between rounded-lg border px-4 py-2.5 text-sm ${
                splitTotal === 100
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-amber-200 bg-amber-50 text-amber-800"
              }`}
            >
              <span className="font-medium">Tổng cộng</span>
              <span className="font-bold tabular-nums">{splitTotal}%</span>
            </div>

            {splitTotal !== 100 && (
              <p className="mt-2 text-[12.5px] text-amber-700">
                Cần tổng đúng 100% để phân bổ hoạt động.
              </p>
            )}

            {/* Trực quan */}
            <div className="mt-4 flex h-3 overflow-hidden rounded-full bg-slate-100">
              <Bar pct={settings.budgetSplit.hotel} className="bg-violet-500" />
              <Bar pct={settings.budgetSplit.restaurant} className="bg-orange-500" />
              <Bar pct={settings.budgetSplit.attraction} className="bg-sky-500" />
              <Bar pct={settings.budgetSplit.activity} className="bg-emerald-500" />
            </div>
          </div>
        </section>

        {/* ---- Trọng số scoring ---- */}
        <section className="card overflow-hidden lg:col-span-2" aria-labelledby="weights-h">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/70 px-5 py-4">
            <h2
              id="weights-h"
              className="flex items-center gap-2 text-[15px] font-semibold text-slate-900"
            >
              <span className="text-brand-600">
                <IconSettings size={16} />
              </span>
              Trọng số Recommendation Engine
            </h2>

            <button
              onClick={() =>
                setSettings((s) => ({
                  ...s,
                  weights: { ...MOCK_SETTINGS.weights },
                }))
              }
              className="btn btn-ghost !py-1.5 !text-[13px]"
            >
              Khôi phục mặc định
            </button>
          </div>

          <div className="p-5">
            <p className="text-[13px] leading-relaxed text-slate-600">
              Trọng số weighted scoring. Backend đã có preset sẵn ở{" "}
              <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px]">
                GET /api/planner/presets
              </code>{" "}
              (Tiết kiệm / Ẩm thực / Khám phá / Cân bằng).
            </p>

            <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2">
              {(Object.keys(settings.weights) as Array<
                keyof typeof MOCK_SETTINGS.weights
              >).map((key) => (
                <div key={key} className="rounded-xl border border-slate-200 p-4">
                  <div className="flex items-center justify-between text-sm">
                    <label htmlFor={`w-${key}`} className="font-medium text-slate-700">
                      {WEIGHT_LABEL[key]}
                    </label>
                    <span className="tabular-nums font-semibold text-slate-900">
                      {settings.weights[key].toFixed(2)}
                    </span>
                  </div>
                  <input
                    id={`w-${key}`}
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={settings.weights[key]}
                    onChange={(e) => setWeight(key, Number(e.target.value))}
                    className="mt-2 w-full accent-brand-600"
                  />
                </div>
              ))}
            </div>

            <div
              className={`mt-4 flex items-center justify-between rounded-lg border px-4 py-2.5 text-sm ${
                Math.abs(weightTotal - 1) < 0.001
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-amber-200 bg-amber-50 text-amber-800"
              }`}
            >
              <span className="font-medium">
                Tổng trọng số
                {Math.abs(weightTotal - 1) >= 0.001 &&
                  " — RecommendationEngine.normalizeWeights() sẽ tự chuẩn hóa"}
              </span>
              <span className="font-bold tabular-nums">
                {weightTotal.toFixed(2)}
              </span>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

function NumberField({
  label,
  value,
  onChange,
  suffix,
  hint,
  step,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  suffix?: string;
  hint?: string;
  step?: number;
}) {
  return (
    <div>
      <label className="mb-1.5 block text-sm font-medium text-slate-700">
        {label}
      </label>
      <div className="flex items-center gap-2">
        <input
          type="number"
          value={value}
          step={step}
          min={0}
          onChange={(e) => onChange(Number(e.target.value))}
          className="field !w-auto tabular-nums"
        />
        {suffix && <span className="text-sm text-slate-500">{suffix}</span>}
      </div>
      {hint && <p className="mt-1 text-xs text-slate-400">{hint}</p>}
    </div>
  );
}

function Bar({ pct, className }: { pct: number; className: string }) {
  if (pct <= 0) return null;
  return <div className={className} style={{ width: `${pct}%` }} />;
}
