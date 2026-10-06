"use client";

import Link from "next/link";
import {
  IconDatabase,
  IconRoute,
  IconStarFilled,
  IconUser,
  IconTrend,
  IconAlert,
  IconShield,
  IconWallet,
  IconChart,
} from "../../components/Icons";
import { MOCK_PLACES, MOCK_REVIEWS, MOCK_POSTS } from "../../lib/mockPlaces";
import { formatVND, formatDateVN } from "../../lib/format";
import { CATEGORY_STYLE, FALLBACK_STYLE } from "../../components/PlaceCard";
import type { AdminMetric } from "../../lib/types";

/**
 * Dashboard quản trị — /admin
 *
 * Số liệu tính từ mock. Khi có backend, thay bằng:
 *  - GET /api/destinations?limit=...   → places
 *  - GET /api/trips                    → itineraries (tripController.listTrips)
 *  - Review / User / Post              → CHƯA có route
 */

const METRICS: AdminMetric[] = [
  {
    label: "Địa điểm",
    value: MOCK_PLACES.length.toString(),
    hint: "bản ghi trong Place",
    delta: "+3 tuần này",
    deltaTone: "up",
  },
  {
    label: "Lịch trình",
    value: "128",
    hint: "Itinerary đã tạo",
    delta: "+12 tuần này",
    deltaTone: "up",
  },
  {
    label: "Đánh giá",
    value: MOCK_REVIEWS.length.toString(),
    hint: `${MOCK_REVIEWS.filter((r) => r.status === "pending").length} chờ duyệt`,
    deltaTone: "flat",
  },
  {
    label: "Bài viết",
    value: MOCK_POSTS.length.toString(),
    hint: "Post cộng đồng",
    delta: "+1 tuần này",
    deltaTone: "up",
  },
];

/** Thống kê theo thành phố — nhóm từ mock places. */
const CITY_STATS = Object.entries(
  MOCK_PLACES.reduce<Record<string, number>>((acc, p) => {
    acc[p.city] = (acc[p.city] ?? 0) + 1;
    return acc;
  }, {}),
)
  .sort((a, b) => b[1] - a[1])
  .map(([city, count]) => ({ city, count }));

const PENDING_REVIEWS = MOCK_REVIEWS.filter((r) => r.status === "pending");

export default function AdminDashboard() {
  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow text-brand-600">Tổng quan</p>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900">
            Bảng điều khiển
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Tình trạng dữ liệu và các tác vụ cần xử lý.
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
            {PENDING_REVIEWS.length > 0 && (
              <span className="rounded-full bg-white/25 px-1.5 text-[11px]">
                {PENDING_REVIEWS.length}
              </span>
            )}
          </Link>
        </div>
      </div>

      {/* Metrics */}
      <section aria-label="Chỉ số" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {METRICS.map((m) => (
          <div key={m.label} className="card p-4">
            <p className="eyebrow text-slate-400">{m.label}</p>
            <p className="mt-2 text-2xl font-bold tabular-nums tracking-tight text-slate-900">
              {m.value}
            </p>
            <p className="mt-1 text-xs text-slate-500">{m.hint}</p>
            {m.delta && (
              <p
                className={`mt-2 inline-flex items-center gap-1 text-[11.5px] font-semibold ${
                  m.deltaTone === "up"
                    ? "text-emerald-600"
                    : m.deltaTone === "down"
                      ? "text-rose-600"
                      : "text-slate-400"
                }`}
              >
                <IconTrend size={12} />
                {m.delta}
              </p>
            )}
          </div>
        ))}
      </section>

      {/* Cảnh báo + thống kê thành phố */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Cảnh báo */}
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
            {PENDING_REVIEWS.length > 0 ? (
              PENDING_REVIEWS.map((r) => (
                <li key={r.id} className="flex items-start gap-3 px-5 py-4">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                    <IconStarFilled size={15} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-slate-900">
                      {r.userName} · {r.rating}/5
                    </p>
                    <p className="mt-0.5 line-clamp-2 text-[13px] leading-relaxed text-slate-600">
                      {r.comment}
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

            {/* Cảnh báo bảo mật */}
            <li className="flex items-start gap-3 bg-amber-50/60 px-5 py-4">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-amber-600 ring-1 ring-amber-200">
                <IconShield size={15} />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900">
                  Khu vực quản trị chưa được bảo vệ
                </p>
                <p className="mt-0.5 text-[13px] leading-relaxed text-slate-600">
                  Backend không có middleware xác thực. Cần thêm{" "}
                  <code className="rounded bg-white px-1 py-0.5 font-mono text-[11px]">
                    requireAuth
                  </code>{" "}
                  /{" "}
                  <code className="rounded bg-white px-1 py-0.5 font-mono text-[11px]">
                    isAdmin
                  </code>{" "}
                  trước khi đưa vào vận hành.
                </p>
              </div>
            </li>

            <li className="flex items-start gap-3 bg-slate-50 px-5 py-4">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-slate-500 ring-1 ring-slate-200">
                <IconDatabase size={15} />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900">
                  Thiếu route cho Review &amp; Post
                </p>
                <p className="mt-0.5 text-[13px] leading-relaxed text-slate-600">
                  Model đã có trong schema nhưng chưa có controller/route tương
                  ứng — 2 mục này đang chạy hoàn toàn trên mock.
                </p>
              </div>
            </li>
          </ul>
        </section>

        {/* Thống kê theo thành phố */}
        <section className="card overflow-hidden" aria-labelledby="city-h">
          <div className="border-b border-slate-100 bg-slate-50/70 px-5 py-4">
            <h2
              id="city-h"
              className="flex items-center gap-2 text-[15px] font-semibold text-slate-900"
            >
              <span className="text-brand-600">
                <IconChart size={16} />
              </span>
              Địa điểm theo thành phố
            </h2>
          </div>

          <ul className="p-5 space-y-3">
            {CITY_STATS.map(({ city, count }) => {
              const pct = (count / MOCK_PLACES.length) * 100;
              return (
                <li key={city}>
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium text-slate-700">{city}</span>
                    <span className="tabular-nums text-slate-500">{count}</span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-brand-500 transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="border-t border-slate-100 px-5 py-4">
            <p className="eyebrow text-slate-400">Ngân sách bình quân</p>
            <p className="mt-1.5 text-xl font-bold tabular-nums text-slate-900">
              {formatVND(
                Math.round(
                  MOCK_PLACES.reduce((s, p) => s + (p.avgPriceVnd ?? 0), 0) /
                    MOCK_PLACES.length,
                ),
              )}
            </p>
            <p className="mt-1 text-[11.5px] text-slate-400">
              trên tổng {MOCK_PLACES.length} địa điểm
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
              <tr className="text-[11px] uppercase tracking-wide text-slate-400">
                <th className="px-5 py-3 font-medium">Tên</th>
                <th className="px-5 py-3 font-medium">Danh mục</th>
                <th className="px-5 py-3 font-medium">Thành phố</th>
                <th className="px-5 py-3 font-medium text-right">Giá</th>
                <th className="px-5 py-3 font-medium text-right">Đánh giá</th>
                <th className="px-5 py-3 font-medium">Nguồn giá</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {MOCK_PLACES.slice(0, 6).map((p) => {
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
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${s.chip}`}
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
                    <td className="px-5 py-3 text-xs text-slate-500">
                      {p.priceSource ?? "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Shortcuts */}
      <section aria-label="Truy cập nhanh" className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <AdminLink
          href="/admin/itineraries"
          icon={<IconRoute size={18} />}
          title="Lịch trình"
          desc="Xem, sửa và xóa hành trình đã tạo"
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
