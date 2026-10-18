"use client";

import { useEffect, useState } from "react";
import {
  IconSettings,
  IconShield,
  IconWallet,
  IconCheck,
  IconAlert,
} from "../../../components/Icons";
import { apiFetch } from "../../../lib/auth";
import { formatVND } from "../../../lib/format";

export interface SystemSettings {
  defaultBudgetVnd: number;
  defaultDays: number;
  defaultPeople: number;
  maxDays: number;
  priceFreshnessDays: number;
  weights: {
    cost: number;
    food: number;
    shopping: number;
    entertainment: number;
  };
  budgetSplit: {
    hotel: number;
    restaurant: number;
    attraction: number;
    activity: number;
  };
}

const DEFAULT_SETTINGS: SystemSettings = {
  defaultBudgetVnd: 5_000_000,
  defaultDays: 3,
  defaultPeople: 2,
  maxDays: 14,
  priceFreshnessDays: 30,
  weights: {
    cost: 0.25,
    food: 0.25,
    shopping: 0.25,
    entertainment: 0.25,
  },
  budgetSplit: {
    hotel: 40,
    restaurant: 30,
    attraction: 15,
    activity: 15,
  },
};

/**
 * Cấu hình hệ thống — /admin/settings
 *
 * Đã kết nối cơ sở dữ liệu thật qua `GET/PUT /api/admin/settings`:
 *  - `budgetSplit` → phân bổ ngân sách theo hạng mục (lưu trú, ăn uống, tham quan, hoạt động)
 *  - `weights` → trọng số xếp hạng gợi ý của RecommendationEngine
 *  - `priceFreshnessDays` → thời hạn xác minh lại giá
 *  - `defaultBudgetVnd`, `defaultDays`, `defaultPeople`, `maxDays` → tham số mặc định
 */
export default function AdminSettingsPage() {
  const [settings, setSettings] = useState<SystemSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    const ctrl = new AbortController();
    setLoading(true);
    apiFetch<{ data: SystemSettings }>("/admin/settings", { signal: ctrl.signal })
      .then((res) => {
        if (res.data) setSettings(res.data);
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setNotice({
          type: "error",
          text: err instanceof Error ? err.message : "Không tải được cấu hình hệ thống.",
        });
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setLoading(false);
      });

    return () => ctrl.abort();
  }, []);

  function flash(msg: string, type: "success" | "error" = "success") {
    setNotice({ type, text: msg });
    setTimeout(() => setNotice(null), 4000);
  }

  function setBudget<K extends keyof SystemSettings["budgetSplit"]>(
    key: K,
    value: number,
  ) {
    setSettings((s) => ({
      ...s,
      budgetSplit: { ...s.budgetSplit, [key]: value },
    }));
  }

  function setWeight<K extends keyof SystemSettings["weights"]>(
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

  async function handleSave() {
    if (splitTotal !== 100) {
      flash("Tổng phân bổ ngân sách phải bằng đúng 100% trước khi lưu.", "error");
      return;
    }

    setSaving(true);
    try {
      const res = await apiFetch<{ data: SystemSettings; message?: string }>("/admin/settings", {
        method: "PUT",
        json: settings,
      });
      if (res.data) setSettings(res.data);
      flash(res.message || "Đã lưu cấu hình vĩnh viễn vào cơ sở dữ liệu thành công!", "success");
    } catch (err: any) {
      flash(err?.message || "Lỗi khi lưu cấu hình.", "error");
    } finally {
      setSaving(false);
    }
  }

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
            Tham số mặc định cho lập lịch trình và gợi ý (lưu trực tiếp trong PostgreSQL)
          </p>
        </div>

        <button
          onClick={handleSave}
          disabled={saving || loading || splitTotal !== 100}
          className="btn btn-primary disabled:opacity-50"
        >
          <IconCheck size={16} />
          {saving ? "Đang lưu..." : "Lưu cấu hình"}
        </button>
      </div>

      {loading && (
        <div className="card px-5 py-4 text-sm text-slate-500">
          Đang tải cấu hình từ cơ sở dữ liệu...
        </div>
      )}

      {notice && (
        <p
          role="status"
          className={`flex items-center gap-2 rounded-lg border px-4 py-2.5 text-sm ${
            notice.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          {notice.type === "success" ? <IconCheck size={15} /> : <IconAlert size={15} />}
          {notice.text}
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
              hint="Giá quá hạn sẽ được xác minh lại"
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
              Tỉ lệ phân bổ tổng ngân sách cho từng hạng mục theo kinh nghiệm lập kế hoạch.
            </p>

            <div className="mt-4 space-y-4">
              {(Object.keys(settings.budgetSplit) as Array<
                keyof SystemSettings["budgetSplit"]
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
                Cần tổng đúng 100% để phân bổ hoạt động (hiện tại {splitTotal}%).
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
              Trọng số xếp hạng gợi ý mặc định
            </h2>

            <button
              onClick={() =>
                setSettings((s) => ({
                  ...s,
                  weights: { ...DEFAULT_SETTINGS.weights },
                }))
              }
              className="btn btn-ghost !py-1.5 !text-[13px]"
            >
              Khôi phục mặc định
            </button>
          </div>

          <div className="p-5">
            <p className="text-[13px] leading-relaxed text-slate-600">
              Điều chỉnh mức độ ưu tiên của từng tiêu chí khi xếp hạng gợi ý.
            </p>

            <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2">
              {(Object.keys(settings.weights) as Array<
                keyof SystemSettings["weights"]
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
