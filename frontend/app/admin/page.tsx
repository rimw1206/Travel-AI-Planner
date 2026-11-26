"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  IconDatabase,
  IconRoute,
  IconStarFilled,
  IconUser,
  IconAlert,
  IconWallet,
  IconChart,
  IconComment,
} from "../../components/Icons";
import { apiFetch } from "../../lib/auth";
import { formatVND, formatDateVN } from "../../lib/format";
import { CATEGORY_STYLE, FALLBACK_STYLE } from "../../components/PlaceCard";
import type { AdminMetric, AdminStats } from "../../lib/types";

/**
 * Dashboard quản trị — /admin
 *
 * Số liệu thật từ `GET /api/admin/stats` (đếm user/place/trip/review/post,
 * nhóm địa điểm theo thành phố, đánh giá chờ duyệt). Toàn bộ endpoint
 * `/api/admin/*` đều yêu cầu role ADMIN — xem backend/src/routes/adminRoutes.ts.
 */

export default function AdminDashboard() {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    const ctrl = new AbortController();
    setLoading(true);
    apiFetch<{ data: AdminStats }>("/admin/stats", { signal: ctrl.signal })
      .then((res) => setStats(res.data))
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setLoadError(
          err instanceof Error ? err.message : "Không tải được số liệu",
        );
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setLoading(false);
      });
    return () => ctrl.abort();
  }, []);

  const c = stats?.counts;
  const metrics: AdminMetric[] = [
    {
      label: "Địa điểm",
      value: (c?.places ?? 0).toString(),
      hint: `${stats?.byCity.length ?? 0} thành phố`,
    },
    {
      label: "Lịch trình",
      value: (c?.trips ?? 0).toString(),
      hint: `${c?.users ?? 0} người dùng`,
    },
    {
      label: "Đánh giá",
      value: (c?.reviews ?? 0).toString(),
      hint: `${c?.reviewsPending ?? 0} chờ duyệt`,
    },
    {
      label: "Bài viết",
      value: (c?.posts ?? 0).toString(),
      hint: `${c?.comments ?? 0} bình luận`,
    },
  ];

  const byCity = stats?.byCity ?? [];
  const pendingReviews = stats?.pendingReviews ?? [];
  const recentPlaces = stats?.recentPlaces ?? [];
  const placeTotal = c?.places ?? 0;

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-brand-100 bg-[radial-gradient(circle_at_top_left,_rgba(79,70,229,0.12),_transparent_30%),linear-gradient(180deg,rgba(255,255,255,0.97),rgba(248,250,252,0.99))] p-5 shadow-[0_18px_45px_-28px_rgba(79,70,229,0.35)] sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="eyebrow text-brand-600">Tổng quan</p>
            <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Bảng điều khiển
            </h1>
            <p className="mt-1 text-sm leading-relaxed text-slate-600">
              Tình trạng dữ liệu, tuyển chọn nội dung và nhiệm vụ cần xử lý trong hệ thống.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Link href="/admin/places" className="btn btn-secondary">
              <IconDatabase size={15} />
              Quản lý địa điểm
            </Link>
            <Link href="/admin/reviews" className="btn btn-primary">
              <IconStarFilled size={15} />
              Duyệt đánh giá
              {pendingReviews.length > 0 && (
                <span className="rounded-full bg-white/25 px-1.5 text-[11px]">
                  {pendingReviews.length}
                </span>
              )}
            </Link>
          </div>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          {[
            {
              label: "Trạng thái dữ liệu",
              value: loading ? "Đang tải" : "Ổn định",
              tone: "brand",
            },
            {
              label: "Đánh giá chờ duyệt",
              value: `${pendingReviews.length}`,
              tone: "amber",
            },
            {
              label: "Địa điểm mới nhất",
              value: `${recentPlaces.length}`,
              tone: "slate",
            },
          ].map((item) => (
            <div
              key={item.label}
              className={`rounded-xl border px-3 py-2.5 ${
                item.tone === "brand"
                  ? "border-brand-200 bg-brand-50/80 text-brand-800"
                  : item.tone === "amber"
                    ? "border-amber-200 bg-amber-50 text-amber-700"
                    : "border-slate-200 bg-white text-slate-700"
              }`}
            >
              <p className="text-[11px] font-semibold uppercase tracking-wide opacity-70">{item.label}</p>
              <p className="mt-1 text-base font-bold">{item.value}</p>
            </div>
          ))}
        </div>
      </div>

      {loadError && (
        <p
          role="alert"
          className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-800"
        >
          <IconAlert size={15} />
          {loadError}
        </p>
      )}

      {/* Metrics */}
      <section aria-label="Chỉ số" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {metrics.map((m) => (
          <div key={m.label} className="card p-4">
            <p className="eyebrow text-slate-500">{m.label}</p>
            <p className="mt-2 text-2xl font-bold tabular-nums tracking-tight text-slate-900">
              {loading ? "—" : m.value}
            </p>
            <p className="mt-1 text-xs text-slate-500">{m.hint}</p>
          </div>
        ))}
      </section>

      {/* Cảnh báo + thống kê thành phố */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Cần xử lý */}
        <section className="card overflow-hidden lg:col-span-2" aria-labelledby="alert-h">
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/70 px-5 py-4">
            <h2
              id="alert-h"
              className="flex items-center gap-2 text-[15px] font-semibold text-slate-900"
            >
              <span className="text-amber-500">
                <IconAlert size={16} />
              </span>
              Cần xử lý
            </h2>
            <Link
              href="/admin/reviews"
              className="text-sm font-medium text-brand-600 hover:text-brand-700"
            >
              Xem tất cả →
            </Link>
          </div>

          <ul className="divide-y divide-slate-100">
            {loading ? (
              <li className="px-5 py-10 text-center text-sm text-slate-500">
                Đang tải…
              </li>
            ) : pendingReviews.length > 0 ? (
              pendingReviews.map((r) => (
                <li key={r.id} className="flex items-start gap-3 px-5 py-4">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                    <IconStarFilled size={15} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-slate-900">
                      {r.userName} · {r.rating}/5
                    </p>
                    <p className="mt-0.5 line-clamp-2 text-[13px] leading-relaxed text-slate-600">
                      {r.comment || "(không có nội dung)"}
                    </p>
                  </div>
                  <Link
                    href="/admin/reviews"
                    className="btn btn-secondary !py-1.5 !px-3 shrink-0 !text-[12px]"
                  >
                    Duyệt
                  </Link>
                </li>
              ))
            ) : (
              <li className="px-5 py-10 text-center text-sm text-slate-500">
                Không có đánh giá nào chờ duyệt.
              </li>
            )}

          </ul>
        </section>

        {/* Thống kê theo thành phố */}
        <section className="card overflow-hidden" aria-labelledby="city-h">
          <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-5 py-4">
            <h2
              id="city-h"
              className="flex items-center gap-2 text-[15px] font-semibold text-slate-900"
            >
              <span className="text-brand-600">
                <IconChart size={16} />
              </span>
              Địa điểm theo thành phố
            </h2>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">
              {byCity.length} thành phố
            </span>
          </div>

          <ul className="p-4 space-y-2 max-h-[380px] overflow-y-auto divide-y divide-slate-100/80">
            {byCity.length === 0 ? (
              <li className="py-6 text-center text-sm text-slate-500">
                Chưa có dữ liệu địa điểm.
              </li>
            ) : (
              byCity.map(({ city, count }) => {
                const pct = placeTotal ? (count / placeTotal) * 100 : 0;
                return (
                  <li key={city} className="pt-2 first:pt-0">
                    <Link
                      href={`/admin/places?city=${encodeURIComponent(city)}`}
                      className="group block rounded-lg px-2.5 py-1.5 transition-colors hover:bg-slate-100/70"
                      title={`Quản lý ${count} địa điểm tại ${city}`}
                    >
                      <div className="flex items-center justify-between text-sm">
                        <span className="font-medium text-slate-700 group-hover:text-brand-600 transition-colors flex items-center gap-1.5">
                          {city}
                          <span className="opacity-0 group-hover:opacity-100 text-xs text-brand-500 transition-opacity">
                            →
                          </span>
                        </span>
                        <span className="tabular-nums text-xs font-semibold text-slate-500 bg-slate-50 group-hover:bg-brand-50 group-hover:text-brand-700 px-1.5 py-0.5 rounded transition-colors">
                          {count}
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-brand-500 group-hover:bg-brand-600 transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </Link>
                  </li>
                );
              })
            )}
          </ul>

          <div className="border-t border-slate-100 px-5 py-4">
            <p className="eyebrow text-slate-500">Ngân sách bình quân</p>
            <p className="mt-1.5 text-xl font-bold tabular-nums text-slate-900">
              {formatVND(stats?.avgPriceVnd ?? 0)}
            </p>
            <p className="mt-1 text-[11.5px] text-slate-500">
              trên tổng {placeTotal} địa điểm
            </p>
          </div>
        </section>
      </div>

      {/* Địa điểm mới nhất */}
      <section className="card overflow-hidden" aria-labelledby="recent-h">
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/70 px-5 py-4">
          <h2
            id="recent-h"
            className="flex items-center gap-2 text-[15px] font-semibold text-slate-900"
          >
            <span className="text-brand-600">
              <IconDatabase size={16} />
            </span>
            Địa điểm mới nhất
          </h2>
          <Link
            href="/admin/places"
            className="text-sm font-medium text-brand-600 hover:text-brand-700"
          >
            Quản lý →
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-100 bg-white">
              <tr className="text-[11px] uppercase tracking-wide text-slate-500">
                <th className="px-5 py-3 font-medium">Tên</th>
                <th className="px-5 py-3 font-medium">Danh mục</th>
                <th className="px-5 py-3 font-medium">Thành phố</th>
                <th className="px-5 py-3 font-medium text-right">Giá</th>
                <th className="px-5 py-3 font-medium text-right">Đánh giá</th>
                <th className="px-5 py-3 font-medium">Tạo lúc</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {recentPlaces.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-sm text-slate-500">
                    {loading ? "Đang tải…" : "Chưa có địa điểm nào."}
                  </td>
                </tr>
              ) : (
                recentPlaces.map((p) => {
                  const s = CATEGORY_STYLE[p.category] ?? FALLBACK_STYLE;
                  return (
                    <tr key={p.id} className="transition-colors hover:bg-slate-50">
                      <td className="px-5 py-3">
                        <Link
                          href={`/discover/${p.slug ?? p.id}`}
                          className="font-medium text-slate-900 hover:text-brand-600"
                        >
                          {p.name}
                        </Link>
                      </td>
                      <td className="px-5 py-3">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${s.bg} ${s.border} ${s.text}`}
                        >
                          {s.label}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-slate-600">{p.city}</td>
                      <td className="px-5 py-3 text-right tabular-nums text-slate-700">
                        {(p.avgPriceVnd ?? 0) === 0 ? (
                          <span className="text-emerald-600">Miễn phí</span>
                        ) : (
                          formatVND(p.avgPriceVnd ?? 0)
                        )}
                      </td>
                      <td className="px-5 py-3 text-right tabular-nums text-slate-700">
                        {(p.rating ?? 0).toFixed(1)}
                      </td>
                      <td className="px-5 py-3 text-xs tabular-nums text-slate-500">
                        {p.createdAt ? formatDateVN(p.createdAt) : "—"}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

            {/* Shortcuts */}
      <section aria-label="Truy cập nhanh" className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <AdminLink
          href="/admin/itineraries"
          icon={<IconRoute size={18} />}
          title="Lịch trình"
          desc="Xem, sửa và xóa hành trình đã tạo"
        />
        <AdminLink
          href="/admin/posts"
          icon={<IconComment size={18} />}
          title="Bài viết"
          desc="Quản lý chia sẻ & ghim nổi bật"
        />
        <AdminLink
          href="/admin/users"
          icon={<IconUser size={18} />}
          title="Người dùng"
          desc="Quản lý tài khoản và phân quyền"
        />
        <AdminLink
          href="/admin/settings"
          icon={<IconWallet size={18} />}
          title="Cấu hình"
          desc="Ngân sách mặc định, tỷ trọng scoring"
        />
      </section>
    </div>
  );
}

function AdminLink({
  href,
  icon,
  title,
  desc,
}: {
  href: string;
  icon: JSX.Element;
  title: string;
  desc: string;
}) {
  return (
    <Link
      href={href}
      className="card group flex items-start gap-3 p-4 transition-all hover:-translate-y-0.5 hover:shadow-lift"
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 transition-colors group-hover:bg-brand-600 group-hover:text-white">
        {icon}
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-slate-900 group-hover:text-brand-700">
          {title}
        </span>
        <span className="mt-0.5 block text-[13px] leading-snug text-slate-500">
          {desc}
        </span>
      </span>
    </Link>
  );
}
