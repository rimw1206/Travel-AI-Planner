"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { notFound } from "next/navigation";
import SiteHeader from "../../../components/SiteHeader";
import PlaceCard, {
  CATEGORY_STYLE,
  FALLBACK_STYLE,
  StarRating,
  PRICE_SOURCE_LABEL,
} from "../../../components/PlaceCard";
import PlaceImageGallery from "../../../components/PlaceImageGallery";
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
  IconCheck,
  IconSparkles,
  IconAlert,
  IconUser,
  IconTrash,
} from "../../../components/Icons";
import { confirmModal, alertModal } from "../../../components/AppDialog";
import { formatVND } from "../../../lib/format";
import { apiFetch, useAuth } from "../../../lib/auth";
import type { Place } from "../../../lib/types";

const PlaceDetailMap = dynamic(() => import("../../../components/PlaceDetailMap"), {
  ssr: false,
  loading: () => (
    <div className="h-64 flex items-center justify-center rounded-xl bg-slate-100 text-slate-400 text-xs">
      Đang tải bản đồ…
    </div>
  ),
});

/** Đánh giá trả về từ GET /api/places/:placeId/reviews (đã duyệt) */
interface ReviewItem {
  id: string;
  placeId: string;
  userId?: string;
  userName: string;
  rating: number;
  comment?: string | null;
  status: "approved" | "pending" | "rejected";
  helpful: number;
  /** user hiện tại đã vote "hữu ích" chưa (cần đăng nhập) */
  votedByMe?: boolean;
  createdAt: string;
}

/**
 * Trang chi tiết địa điểm — /discover/[slug].
 *
 * Đánh giá lấy thật từ `GET /api/places/:placeId/reviews` (chỉ bản đã duyệt),
 * gửi đánh giá qua `POST` (cần đăng nhập, trạng thái PENDING chờ admin duyệt).
 */
export default function PlaceDetailPage({
  params,
}: {
  params: { slug: string };
}) {
  // Next 14 truyền params là object đồng bộ; `use` chỉ cần với Promise (Next 15).
  const slug = typeof params?.slug === "string" ? params.slug : "";

  const { user } = useAuth();
  const [place, setPlace] = useState<Place | null>(null);
  const [placeLoading, setPlaceLoading] = useState(true);
  const [placeError, setPlaceError] = useState<string | null>(null);
  const [related, setRelated] = useState<Place[]>([]);
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [myReviews, setMyReviews] = useState<ReviewItem[]>([]);
  const [reviewsLoading, setReviewsLoading] = useState(true);
  const [reviewsError, setReviewsError] = useState<string | null>(null);
  const [formRating, setFormRating] = useState(5);
  const [formComment, setFormComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formState, setFormState] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Bước 1: lấy địa điểm thật theo id hoặc slug (GET /api/destinations/:idOrSlug)
  useEffect(() => {
    const ctrl = new AbortController();
    setPlaceLoading(true);
    apiFetch<{ data: Place }>(`/destinations/${encodeURIComponent(slug)}`, {
      signal: ctrl.signal,
    })
      .then((res) => {
        setPlace(res.data);
        setPlaceError(null);
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setPlace(null);
        setPlaceError(
          err instanceof Error ? err.message : "Không tải được địa điểm",
        );
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setPlaceLoading(false);
      });
    return () => ctrl.abort();
  }, [slug]);

  // Bước 2: tải đánh giá đã duyệt của địa điểm & danh sách đánh giá của chính người dùng
  useEffect(() => {
    if (!place) return;
    const ctrl = new AbortController();
    setReviewsLoading(true);
    setReviewsError(null);
    apiFetch<{
      data: ReviewItem[];
      myReviews?: ReviewItem[];
      myReview?: ReviewItem | null;
    }>(`/places/${place.id}/reviews`, { signal: ctrl.signal })
      .then((res) => {
        setReviews(res.data ?? []);
        setMyReviews(res.myReviews ?? (res.myReview ? [res.myReview] : []));
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setReviewsError(
          err instanceof Error ? err.message : "Không tải được đánh giá",
        );
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setReviewsLoading(false);
      });
    return () => ctrl.abort();
  }, [place, user]);

  // Bước 3: các địa điểm cùng thành phố cho khối gợi ý
  useEffect(() => {
    if (!place) return;
    const ctrl = new AbortController();
    apiFetch<{ data: Place[] }>(
      `/destinations?city=${encodeURIComponent(place.city)}&limit=8`,
      { signal: ctrl.signal },
    )
      .then((res) =>
        setRelated((res.data ?? []).filter((p) => p.id !== place.id).slice(0, 3)),
      )
      .catch(() => setRelated([]));
    return () => ctrl.abort();
  }, [place]);

  async function handleDeleteReview(reviewId: string) {
    const ok = await confirmModal({
      title: "Xác nhận xóa đánh giá",
      message: "Bạn có chắc chắn muốn xóa đánh giá này không?",
      confirmText: "Xóa đánh giá",
      type: "danger",
    });
    if (!ok) return;

    try {
      await apiFetch(`/reviews/${reviewId}`, { method: "DELETE" });
      setReviews((prev) => prev.filter((r) => r.id !== reviewId));
      setMyReviews((prev) => prev.filter((r) => r.id !== reviewId));
    } catch (err) {
      await alertModal({
        title: "Không thể xóa đánh giá",
        message: err instanceof Error ? err.message : "Đã xảy ra lỗi khi xóa đánh giá.",
        type: "danger",
      });
    }
  }

  async function handleSubmitReview(e: React.FormEvent) {
    e.preventDefault();
    if (!place) {
      setFormState({
        type: "error",
        text: "Chưa tải được địa điểm — không thể gửi đánh giá.",
      });
      return;
    }
    setSubmitting(true);
    setFormState(null);
    try {
      const res = await apiFetch<{ data?: ReviewItem; message?: string }>(
        `/places/${place.id}/reviews`,
        {
          method: "POST",
          json: {
            rating: formRating,
            comment: formComment.trim() || undefined,
          },
        },
      );
      if (res.data) {
        setMyReviews((prev) => [
          res.data!,
          ...prev.filter((r) => r.id !== res.data!.id),
        ]);
      }
      setFormState({
        type: "success",
        text:
          res.message ||
          "Đã gửi đánh giá thành công! Đánh giá của bạn đã được hiển thị công khai.",
      });
      setFormComment("");
      setFormRating(5);
      // Tải lại danh sách đánh giá từ backend
      apiFetch<{
        data: ReviewItem[];
        myReviews?: ReviewItem[];
        myReview?: ReviewItem | null;
      }>(`/places/${place.id}/reviews`)
        .then((r) => {
          setReviews(r.data ?? []);
          setMyReviews(r.myReviews ?? (r.myReview ? [r.myReview] : []));
        })
        .catch(() => {});
    } catch (err) {
      setFormState({
        type: "error",
        text: err instanceof Error ? err.message : "Gửi đánh giá thất bại",
      });
    } finally {
      setSubmitting(false);
    }
  }

  if (placeLoading) {
    return (
      <div className="min-h-screen bg-slate-50">
        <SiteHeader active="/discover" />
        <main className="mx-auto max-w-6xl px-4 py-16 text-center text-sm text-slate-500 sm:px-6">
          Đang tải địa điểm…
        </main>
      </div>
    );
  }

  if (!place) {
    if (placeError) {
      return (
        <div className="min-h-screen bg-slate-50">
          <SiteHeader active="/discover" />
          <main className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
            <div className="card mx-auto max-w-md p-8 text-center">
              <h1 className="text-lg font-semibold text-slate-900">
                Không tải được địa điểm
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                {placeError}
              </p>
              <Link href="/discover" className="btn btn-primary mt-4 inline-flex">
                Quay lại Khám phá
              </Link>
            </div>
          </main>
        </div>
      );
    }
    notFound();
  }

  const style = CATEGORY_STYLE[place.category] ?? FALLBACK_STYLE;
  const approved = reviews;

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

        {/* Thư viện ảnh địa điểm */}
        <div className="mb-6">
          <PlaceImageGallery
            images={place.images}
            placeName={place.name}
            categoryLabel={style.label}
            categoryChip={style.chip}
          />
        </div>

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

                <div className="flex flex-wrap items-center justify-between gap-2">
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
                {place.openingHours && (
                  <InfoCell
                    icon={<IconClock size={15} />}
                    label="Giờ mở cửa"
                    value={
                      typeof place.openingHours === "string"
                        ? place.openingHours
                        : (place.openingHours as any)?.open
                        ? `${(place.openingHours as any).open} - ${(place.openingHours as any).close || ""}`
                        : "Xem chi tiết"
                    }
                  />
                )}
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
                  className={place.openingHours ? "sm:col-span-2" : ""}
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
                  {reviewsLoading ? "Đang tải…" : `${approved.length} đánh giá`}
                </span>
              </div>

              <div className="divide-y divide-slate-100">
                {reviewsError ? (
                  <p
                    role="alert"
                    className="px-5 py-8 text-center text-sm text-red-600"
                  >
                    {reviewsError}
                  </p>
                ) : approved.length > 0 ? (
                  approved.map((r) => (
                    <ReviewRow
                      key={r.id}
                      review={r}
                      canVote={!!user}
                      canDelete={Boolean(user && (r.userId === user.id || user.role === "ADMIN"))}
                      onDelete={() => handleDeleteReview(r.id)}
                    />
                  ))
                ) : (
                  <p className="px-5 py-10 text-center text-sm text-slate-500">
                    {reviewsLoading
                      ? "Đang tải đánh giá…"
                      : "Chưa có đánh giá nào được duyệt cho địa điểm này."}
                  </p>
                )}
              </div>

              {/* Đánh giá của tôi & Viết đánh giá */}
              <div className="border-t border-slate-100 bg-slate-50/50 px-5 py-4">
                {user && user.isEmailVerified ? (
                  <div className="space-y-4">
                    {/* Danh sách các đánh giá đã gửi của người dùng cho địa điểm này */}
                    {myReviews.length > 0 && (
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <p className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                            <IconUser size={15} className="text-brand-600" />
                            Đánh giá của bạn ({myReviews.length})
                          </p>
                          {myReviews.some((r) => r.status === "pending") && (
                            <span className="text-xs text-amber-700 font-medium">
                              Có {myReviews.filter((r) => r.status === "pending").length} đánh giá đang chờ duyệt
                            </span>
                          )}
                        </div>

                        <div className="space-y-2.5">
                          {myReviews.map((rev) => (
                            <div
                              key={rev.id}
                              className={`rounded-xl border p-3.5 space-y-2 text-xs transition-colors ${
                                rev.status === "pending"
                                  ? "border-amber-200 bg-amber-50/80 text-amber-950"
                                  : rev.status === "approved"
                                    ? "border-emerald-200 bg-emerald-50/70 text-emerald-950"
                                    : "border-rose-200 bg-rose-50/70 text-rose-950"
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  <StarRating value={rev.rating} size={12} />
                                  <span className="font-semibold tabular-nums">
                                    {rev.rating}/5
                                  </span>
                                  <time className="text-[11px] text-slate-500">
                                    {new Intl.DateTimeFormat("vi-VN", {
                                      day: "2-digit",
                                      month: "2-digit",
                                      year: "numeric",
                                    }).format(new Date(rev.createdAt))}
                                  </time>
                                </div>
                                <div className="flex items-center gap-2">
                                  <span
                                    className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                                      rev.status === "pending"
                                        ? "bg-amber-100 border-amber-300 text-amber-800"
                                        : rev.status === "approved"
                                          ? "bg-emerald-100 border-emerald-300 text-emerald-800"
                                          : "bg-rose-100 border-rose-300 text-rose-800"
                                    }`}
                                  >
                                    {rev.status === "pending"
                                      ? "Chờ duyệt"
                                      : rev.status === "approved"
                                        ? "Đã duyệt"
                                        : "Từ chối"}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteReview(rev.id)}
                                    title="Xóa đánh giá của bạn"
                                    className="rounded p-1 text-slate-400 hover:bg-rose-100 hover:text-rose-600 transition-colors"
                                  >
                                    <IconTrash size={13} />
                                  </button>
                                </div>
                              </div>

                              {rev.comment && (
                                <p className="leading-relaxed bg-white/90 p-2.5 rounded-lg border border-slate-200/60 text-slate-800">
                                  {rev.comment}
                                </p>
                              )}

                              <p className="text-[11px] text-slate-500">
                                {rev.status === "pending"
                                  ? "Đang chờ quản trị viên phê duyệt trước khi hiển thị công khai."
                                  : rev.status === "approved"
                                    ? "Đã được phê duyệt và hiển thị trong danh sách công khai."
                                    : "Đánh giá không được phê duyệt."}
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Form viết đánh giá tiếp (luôn cho phép viết thêm đánh giá mới) */}
                    <form
                      onSubmit={handleSubmitReview}
                      className={`space-y-3 ${myReviews.length > 0 ? "pt-3 border-t border-slate-200/70" : ""}`}
                    >
                      <p className="text-sm font-semibold text-slate-900">
                        {myReviews.length > 0 ? "Viết thêm đánh giá mới" : "Viết đánh giá của bạn"}
                      </p>

                      <div
                        role="radiogroup"
                        aria-label="Chấm điểm sao"
                        className="flex items-center gap-1"
                      >
                        {[1, 2, 3, 4, 5].map((n) => (
                          <button
                            key={n}
                            type="button"
                            role="radio"
                            aria-checked={formRating === n}
                            aria-label={`${n} sao`}
                            onClick={() => setFormRating(n)}
                            className="rounded p-0.5 transition-transform hover:scale-110"
                          >
                            <IconStarFilled
                              size={22}
                              className={
                                n <= formRating
                                  ? "text-amber-400"
                                  : "text-slate-300"
                              }
                            />
                          </button>
                        ))}
                        <span className="ml-2 text-xs font-medium tabular-nums text-slate-500">
                          {formRating}/5
                        </span>
                      </div>

                      <textarea
                        name="comment"
                        value={formComment}
                        onChange={(e) => setFormComment(e.target.value)}
                        rows={3}
                        maxLength={1000}
                        placeholder="Chia sẻ trải nghiệm hoặc lần ghé thăm tiếp theo của bạn (không bắt buộc)…"
                        aria-label="Nội dung đánh giá"
                        className="field !h-auto resize-y"
                      />

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-xs text-amber-700 font-medium">
                          <IconClock size={13} className="text-amber-600" />
                          Đánh giá sẽ được gửi ở trạng thái chờ duyệt trước khi hiển thị công khai.
                        </span>
                        <button
                          type="submit"
                          disabled={submitting}
                          className="btn btn-primary !py-2 !px-4 text-[13px]"
                        >
                          {submitting ? "Đang gửi…" : myReviews.length > 0 ? "Gửi đánh giá thêm" : "Gửi đánh giá"}
                        </button>
                      </div>

                      {formState && (
                        <p
                          role="status"
                          className={`rounded-lg border px-3 py-2 text-[13px] leading-relaxed ${
                            formState.type === "error"
                              ? "border-red-200 bg-red-50 text-red-700"
                              : "border-emerald-200 bg-emerald-50 text-emerald-700"
                          }`}
                        >
                          {formState.text}
                        </p>
                      )}
                    </form>
                  </div>
                ) : user ? (
                  <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-4 text-xs text-amber-900 space-y-2">
                    <div className="flex items-center gap-2 font-bold text-sm">
                      <IconShield size={16} className="text-amber-600" />
                      Xác thực email để gửi đánh giá
                    </div>
                    <p className="leading-relaxed">
                      Để ngăn chặn đánh giá giả mạo và bảo vệ tính xác thực của cộng đồng, chỉ những tài khoản đã xác thực email mới có thể gửi đánh giá địa điểm.
                    </p>
                    <div>
                      <Link
                        href="/profile"
                        className="inline-flex items-center gap-1.5 font-bold text-brand-700 bg-white border border-amber-200 px-3 py-1.5 rounded-lg hover:bg-amber-100 transition-colors"
                      >
                        Đến trang Hồ sơ để xác thực ngay →
                      </Link>
                    </div>
                  </div>
                ) : (
                  <p className="flex flex-wrap items-center gap-1.5 text-xs leading-relaxed text-slate-500">
                    <span className="shrink-0 text-slate-400">
                      <IconShield size={13} />
                    </span>
                    <Link
                      href={`/login?next=${encodeURIComponent(`/discover/${slug}`)}`}
                      className="font-semibold text-brand-600 hover:text-brand-700"
                    >
                      Đăng nhập
                    </Link>
                    để viết đánh giá cho địa điểm này.
                  </p>
                )}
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
            {/* Chi phí tham khảo của địa điểm */}
            <div className="card p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <p className="eyebrow flex items-center gap-1.5 text-slate-500 font-bold">
                  <IconWallet size={14} className="text-brand-600" /> Chi phí tham khảo
                </p>
                <span className="text-xs font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                  {priceLevelText(place.priceLevel)}
                </span>
              </div>
              <div className="flex items-baseline justify-between">
                <span className="text-sm text-slate-500">Mức giá trung bình:</span>
                <span className="text-lg font-bold text-slate-900">
                  {free ? (
                    <span className="text-emerald-600 font-semibold">Miễn phí vé vào</span>
                  ) : (
                    <>
                      {formatVND(place.avgPriceVnd ?? 0)}
                      {place.category === "HOTEL" && (
                        <span className="text-xs font-normal text-slate-400"> / đêm</span>
                      )}
                      {place.category === "RESTAURANT" && (
                        <span className="text-xs font-normal text-slate-400"> / người</span>
                      )}
                    </>
                  )}
                </span>
              </div>
              <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600 leading-relaxed space-y-1">
                <p className="font-semibold text-slate-700">💡 Mẹo dự trù kinh phí:</p>
                <p>
                  {place.category === "HOTEL"
                    ? "Giá phòng có thể thay đổi vào cuối tuần hoặc dịp lễ tết. Nên đặt trước 1-2 tuần."
                    : place.category === "RESTAURANT"
                    ? "Mức giá ước tính cho 1 người ăn uống tiêu chuẩn. Hãy thêm vào lịch trình để AI tự động cộng vào tổng ngân sách cả chuyến!"
                    : free
                    ? "Điểm tham quan không thu vé vào cổng. Thích hợp cho chuyến đi tiết kiệm ngân sách."
                    : "Chi phí vé vào cổng hoặc dịch vụ tham khảo. Sẽ được tổng hợp chính xác khi bạn lên lịch trình."}
                </p>
              </div>
            </div>

            <div className="card p-5">
              <p className="eyebrow text-slate-400">Thêm vào lịch trình</p>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Yêu cầu AI đưa <strong className="text-slate-900">{place.name}</strong>{" "}
                vào hành trình du lịch tại {place.city}.
              </p>
              <Link
                href={`/?city=${encodeURIComponent(place.city)}&mustVisit=${encodeURIComponent(place.name)}`}
                className="btn btn-primary mt-4 w-full flex items-center justify-center gap-2 font-semibold shadow-sm"
              >
                <IconSparkles size={16} />
                Tạo lịch trình với địa điểm này
              </Link>
            </div>

            <div className="card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <p className="eyebrow flex items-center gap-1.5 text-slate-500 font-bold">
                  <IconPin size={13} className="text-brand-600" /> Bản đồ & Vị trí
                </p>
              </div>

              {/* Bản đồ tương tác Leaflet chi tiết cho địa điểm */}
              <PlaceDetailMap place={place} />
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
  className = "",
}: {
  icon: JSX.Element;
  label: string;
  value: string;
  className?: string;
}) {
  return (
    <div className={`flex items-start gap-3 bg-white p-4 ${className}`}>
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
  canVote,
  canDelete,
  onDelete,
}: {
  review: {
    id: string;
    userName: string;
    rating: number;
    comment?: string | null;
    createdAt: string;
    helpful: number;
    votedByMe?: boolean;
  };
  /** false khi chưa đăng nhập → nút vote bị vô hiệu */
  canVote: boolean;
  canDelete?: boolean;
  onDelete?: () => void;
}) {
  const [voted, setVoted] = useState(review.votedByMe ?? false);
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

          <div className="mt-3 flex items-center gap-4">            <button
              onClick={async () => {
                if (!canVote || voted) return;
                setVoted(true);
                try {
                  await apiFetch(`/reviews/${review.id}/helpful`, {
                    method: "POST",
                  });
                } catch (err) {
                  const msg = err instanceof Error ? err.message : "";
                  // Đã bình chọn từ trước (409) → giữ trạng thái
                  if (msg.includes("đã bình chọn")) return;
                  setVoted(false); // rollback nếu API lỗi thật
                }
              }}
              disabled={!canVote || voted}
              aria-pressed={voted}
              title={
                !canVote
                  ? "Đăng nhập để bình chọn hữu ích"
                  : voted
                    ? "Bạn đã bình chọn đánh giá này"
                    : "Bình chọn đánh giá hữu ích"
              }
              className={`flex items-center gap-1.5 text-xs font-medium transition-colors disabled:cursor-default ${
                voted ? "text-rose-600" : "text-slate-500 hover:text-slate-700"
              } ${!canVote ? "opacity-60" : ""}`}
            >
              <IconHeart size={13} className={voted ? "fill-current" : ""} />
              Hữu ích {review.helpful + (voted && !(review.votedByMe ?? false) ? 1 : 0)}
            </button>
            <span className="flex items-center gap-1.5 text-xs text-slate-400">
              <IconComment size={13} />
              Trả lời
            </span>
            {canDelete && onDelete && (
              <button
                type="button"
                onClick={onDelete}
                className="ml-auto flex items-center gap-1 text-xs font-medium text-slate-400 hover:text-rose-600 transition-colors"
                title="Xóa đánh giá này"
              >
                <IconTrash size={13} />
                Xóa
              </button>
            )}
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
