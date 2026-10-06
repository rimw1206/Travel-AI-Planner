"use client";

import { use, useState } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import SiteHeader from "../../../components/SiteHeader";
import PlaceCard, {
  CATEGORY_STYLE,
  FALLBACK_STYLE,
  StarRating,
  PRICE_SOURCE_LABEL,
} from "../../../components/PlaceCard";
import BudgetSummary from "../../../components/BudgetSummary";
import {
  IconArrowLeft,
  IconPin,
  IconTag,
  IconClock,
  IconWallet,
  IconStarFilled,
  IconHeart,
  IconComment,
  IconShield,
  IconCompass,
} from "../../../components/Icons";
import { MOCK_PLACES, MOCK_REVIEWS, CITIES } from "../../../lib/mockPlaces";
import { formatVND } from "../../../lib/format";
import type { Place } from "../../../lib/types";

/**
 * Trang chi tiết địa điểm — /discover/[slug].
 *
 * Backend đã có `GET /api/destinations/:idOrSlug`
 * (placeController.getPlace) trả `{ data: Place }`.
 * Đánh giá dùng mock — backend CHƯA có route cho Review
 * (chỉ có model trong schema).
 */
export default function PlaceDetailPage({
  params,
}: {
  params: { slug: string };
}) {
  // Next 14 truyền params là object đồng bộ; `use` chỉ cần với Promise (Next 15).
  const slug = typeof params?.slug === "string" ? params.slug : "";

  const place =
    MOCK_PLACES.find((p) => p.slug === slug || p.id === slug) ?? undefined;

  if (!place) notFound();

  const style = CATEGORY_STYLE[place.category] ?? FALLBACK_STYLE;
  const reviews = MOCK_REVIEWS.filter((r) => r.placeId === place.id);
  const approved = reviews.filter((r) => r.status === "approved");
  const related = MOCK_PLACES.filter(
    (p) => p.city === place.city && p.id !== place.id,
  ).slice(0, 3);

  const rating = place.rating ?? 0;
  const free = (place.avgPriceVnd ?? 0) === 0;

  return (
    <div className="min-h-screen bg-slate-50">
      <SiteHeader active="/discover" />

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {/* Breadcrumb */}
        <nav aria-label="Điều hướng" className="mb-5">
          <Link
            href="/discover"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 transition-colors hover:text-brand-600"
          >
            <IconArrowLeft size={15} />
            Quay lại Khám phá
          </Link>
        </nav>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* ============ Cột chính ============ */}
          <div className="lg:col-span-2">
            {/* Header địa điểm */}
            <article className="card overflow-hidden">
              <div className="relative bg-gradient-to-br from-slate-50 via-white to-slate-100 p-6 sm:p-8">
                <span
                  className={`absolute inset-x-0 top-0 h-1 ${style.dot}`}
                  aria-hidden="true"
                />

                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${style.chip}`}
                  >
                    <style.Icon size={12} />
                    {style.label}
                  </span>
                  <span className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600">
                    {place.city}
                  </span>
                </div>

                <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                  {place.name}
                </h1>

                {/* Đánh giá */}
                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
                  <span className="flex items-center gap-2">
                    <StarRating value={rating} size={16} />
                    <span className="text-sm font-bold tabular-nums text-slate-900">
                      {rating.toFixed(1)}
                    </span>
                  </span>
                  {place.reviewCount ? (
                    <span className="text-sm text-slate-500">
                      {place.reviewCount.toLocaleString("vi-VN")} đánh giá
                    </span>
                  ) : null}
                  <span className="text-sm font-semibold text-slate-700">
                    {free ? (
                      <span className="text-emerald-600">Miễn phí</span>
                    ) : (
                      formatVND(place.avgPriceVnd ?? 0)
                    )}
                    {place.category === "HOTEL" && !free && (
                      <span className="font-normal text-slate-400"> /đêm</span>
                    )}
                  </span>
                </div>

                {place.description && (
                  <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-slate-600">
                    {place.description}
                  </p>
                )}
              </div>

              {/* Thông tin chi tiết */}
              <dl className="grid grid-cols-1 gap-px border-t border-slate-100 bg-slate-100 sm:grid-cols-2">
                <InfoCell
                  icon={<IconPin size={15} />}
                  label="Địa chỉ"
                  value={
                    [place.address, place.city].filter(Boolean).join(", ") ||
                    "—"
                  }
                />
                <InfoCell
                  icon={<IconWallet size={15} />}
                  label="Mức giá"
                  value={priceLevelText(place.priceLevel)}
                />
                <InfoCell
                  icon={<IconTag size={15} />}
                  label="Nhãn"
                  value={place.tags.join(", ") || "—"}
                />
                <InfoCell
                  icon={<IconShield size={15} />}
                  label="Nguồn giá"
                  value={
                    place.priceSource
                      ? PRICE_SOURCE_LABEL[place.priceSource]
                      : "Chưa có dữ liệu"
                  }
                />
              </dl>
            </article>

            {/* Đánh giá */}
            <section className="card mt-6 overflow-hidden" aria-labelledby="reviews-h">
              <div className="flex items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/70 px-5 py-4">
                <h2
                  id="reviews-h"
                  className="flex items-center gap-2 text-[15px] font-semibold text-slate-900"
                >
                  <span className="text-amber-500">
                    <IconStarFilled size={16} />
                  </span>
                  Đánh giá
                </h2>
                <span className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600">
                  {approved.length} đã duyệt
                </span>
              </div>

              <div className="divide-y divide-slate-100">
                {approved.length > 0 ? (
                  approved.map((r) => (
                    <ReviewRow key={r.id} review={r} />
                  ))
                ) : (
                  <p className="px-5 py-10 text-center text-sm text-slate-500">
                    Chưa có đánh giá nào được duyệt cho địa điểm này.
                  </p>
                )}
              </div>

              <div className="border-t border-slate-100 bg-slate-50/50 px-5 py-3.5">
                <p className="flex items-start gap-2 text-xs leading-relaxed text-slate-500">
                  <span className="mt-0.5 shrink-0 text-slate-400">
                    <IconShield size={13} />
                  </span>
                  <span>
                    Backend chưa có route cho Review — mới chỉ có model{" "}
                    <code className="rounded bg-slate-200/70 px-1 py-0.5 font-mono text-[11px]">
                      Review
                    </code>{" "}
                    trong schema. Cần thêm{" "}
                    <code className="rounded bg-slate-200/70 px-1 py-0.5 font-mono text-[11px]">
                      reviewRoutes
                    </code>{" "}
                    để CRUD thật.
                  </span>
                </p>
              </div>
            </section>

            {/* Địa điểm lân cận */}
            {related.length > 0 && (
              <section className="mt-6" aria-labelledby="related-h">
                <div className="flex items-center justify-between gap-3">
                  <h2
                    id="related-h"
                    className="flex items-center gap-2 text-lg font-bold tracking-tight text-slate-900"
                  >
                    <span className="text-brand-600">
                      <IconCompass size={17} />
                    </span>
                    Cùng thành phố
                  </h2>
                  <Link
                    href={`/discover?city=${encodeURIComponent(place.city)}`}
                    className="text-sm font-medium text-brand-600 hover:text-brand-700"
                  >
                    Xem tất cả →
                  </Link>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-5 sm:grid-cols-3">
                  {related.map((p) => (
                    <PlaceCard key={p.id} place={p} />
                  ))}
                </div>
              </section>
            )}
          </div>

          {/* ============ Cột phụ ============ */}
          <aside className="space-y-5 lg:sticky lg:top-24 lg:self-start">
            <BudgetSummary
              data={{
                totalBudgetVnd: 1_000_000,
                estimatedTotalCostVnd: place.avgPriceVnd ?? 0,
                isOverBudget: false,
                overBudgetByVnd: 0,
              }}
            />

            <div className="card p-5">
              <p className="eyebrow text-slate-400">Thêm vào lịch trình</p>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Yêu cầu AI đưa <strong className="text-slate-900">{place.name}</strong>{" "}
                vào hành trình của bạn.
              </p>
              <Link href="/" className="btn btn-primary mt-4 w-full">
                Tạo lịch trình với địa điểm này
              </Link>
            </div>

            <div className="card p-5">
              <p className="eyebrow flex items-center gap-1.5 text-slate-400">
                <IconClock size={12} /> Vị trí
              </p>
              {/* Placeholder toạ độ — đã có backend /api/map/geocode */}
              <div className="relative mt-3 h-40 overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
                <div
                  className="absolute inset-0 opacity-60"
                  style={{
                    backgroundImage:
                      "linear-gradient(#cbd5e1 1px, transparent 1px), linear-gradient(90deg, #cbd5e1 1px, transparent 1px)",
                    backgroundSize: "24px 24px",
                  }}
                  aria-hidden="true"
                />
                <span className="absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-600 text-white shadow-lg">
                    <IconPin size={17} />
                  </span>
                  <span className="mt-1 rounded bg-white/95 px-1.5 py-0.5 text-[11px] font-semibold text-slate-700 shadow-sm">
                    {place.name}
                  </span>
                </span>
              </div>
              {place.latitude && place.longitude ? (
                <p className="mt-2 font-mono text-[11px] text-slate-400">
                  {place.latitude.toFixed(4)}, {place.longitude.toFixed(4)}
                </p>
              ) : null}
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}

/* ---------- helpers ---------- */

function InfoCell({
  icon,
  label,
  value,
}: {
  icon: JSX.Element;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-start gap-3 bg-white p-4">
      <span className="mt-0.5 shrink-0 text-brand-500">{icon}</span>
      <div className="min-w-0">
        <dt className="eyebrow text-slate-400">{label}</dt>
        <dd className="mt-0.5 text-sm font-medium leading-snug text-slate-800">
          {value}
        </dd>
      </div>
    </div>
  );
}

function ReviewRow({
  review,
}: {
  review: { id: string; userName: string; rating: number; comment?: string | null; createdAt: string; helpful: number };
}) {
  const [liked, setLiked] = useState(false);
  const initials = review.userName
    .split(" ")
    .slice(-2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();

  return (
    <div className="p-5">
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-100 text-xs font-bold text-brand-700">
          {initials}
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <p className="text-sm font-semibold text-slate-900">
              {review.userName}
            </p>
            <time className="text-xs text-slate-400">
              {new Intl.DateTimeFormat("vi-VN", {
                day: "2-digit",
                month: "2-digit",
                year: "numeric",
              }).format(new Date(review.createdAt))}
            </time>
          </div>

          <div className="mt-1 flex items-center gap-2">
            <StarRating value={review.rating} size={12} />
            <span className="text-xs font-medium tabular-nums text-slate-500">
              {review.rating}/5
            </span>
          </div>

          {review.comment && (
            <p className="mt-2 text-[13px] leading-relaxed text-slate-600">
              {review.comment}
            </p>
          )}

          <div className="mt-3 flex items-center gap-4">
            <button
              onClick={() => setLiked((v) => !v)}
              aria-pressed={liked}
              className={`flex items-center gap-1.5 text-xs font-medium transition-colors ${
                liked ? "text-rose-600" : "text-slate-500 hover:text-slate-700"
              }`}
            >
              <IconHeart size={13} className={liked ? "fill-current" : ""} />
              Hữu ích {review.helpful + (liked ? 1 : 0)}
            </button>
            <span className="flex items-center gap-1.5 text-xs text-slate-400">
              <IconComment size={13} />
              Trả lời
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

function priceLevelText(level?: number | null): string {
  switch (level) {
    case 1:
      return "1 · Bình dân ($)";
    case 2:
      return "2 · Trung bình ($$)";
    case 3:
      return "3 · Cao cấp ($$$)";
    case 4:
      return "4 · Sang trọng ($$$$)";
    default:
      return "Chưa phân loại";
  }
}
