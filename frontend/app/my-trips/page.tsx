"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import SiteHeader from "../../components/SiteHeader";
import { apiFetch, useAuth } from "../../lib/auth";
import type { ApiTrip } from "../../lib/tripMapper";
import {
  IconSearch,
  IconPlus,
  IconTrash,
  IconLink,
  IconCalendar,
  IconWallet,
  IconRoute,
  IconEye,
  IconEdit,
  IconPin,
  IconUsers,
  IconCheck,
  IconSparkles,
} from "../../components/Icons";
import { formatVND, formatDateVN } from "../../lib/format";
import { getCityImage } from "../../lib/cityImages";
import CreateTripModal from "../../components/CreateTripModal";
import { confirmModal, alertModal } from "../../components/AppDialog";

type TripFilter = "all" | "detailed" | "draft" | "public";

interface Trip {
  id: string;
  title: string;
  destination: string;
  days: number;
  nights: number;
  people: number;
  budget: number;
  date: string;
  activityCount: number;
  isPublic: boolean;
  shareSlug: string | null;
  coverImage: string;
  raw: ApiTrip;
}

const CATEGORY_TAG: Record<string, { label: string; chip: string; icon: string }> = {
  HOTEL: { label: "Khách sạn", chip: "bg-blue-50 text-blue-700 border-blue-200", icon: "🏨" },
  RESTAURANT: { label: "Ẩm thực", chip: "bg-amber-50 text-amber-700 border-amber-200", icon: "🍲" },
  FOOD: { label: "Ăn uống", chip: "bg-orange-50 text-orange-700 border-orange-200", icon: "🍜" },
  ATTRACTION: { label: "Tham quan", chip: "bg-emerald-50 text-emerald-700 border-emerald-200", icon: "🏛️" },
  ACTIVITY: { label: "Hoạt động", chip: "bg-purple-50 text-purple-700 border-purple-200", icon: "🎯" },
  TRANSPORT: { label: "Di chuyển", chip: "bg-slate-100 text-slate-700 border-slate-200", icon: "🚗" },
};

function mapTrip(t: ApiTrip): Trip {
  const activityCount =
    t.itineraryDays?.reduce((acc, d) => acc + (d.items?.length || 0), 0) || 0;

  return {
    id: t.id,
    title: t.title,
    destination: t.city,
    days: t.days,
    nights: Math.max(t.days - 1, 0),
    people: t.people || 1,
    // Hạn mức là ngân sách người dùng đặt; chỉ fallback sang tổng cũ để hiển thị dữ liệu legacy.
    budget: t.budgetCapVnd ?? t.totalBudgetVnd ?? 0,
    date: t.createdAt ? t.createdAt.slice(0, 10) : "",
    activityCount,
    isPublic: Boolean(t.isPublic),
    shareSlug: t.shareSlug ?? null,
    coverImage: getCityImage(t.city),
    raw: t,
  };
}

export default function MyTripsPage() {
  const { user, loading: authLoading } = useAuth();
  const [trips, setTrips] = useState<Trip[]>([]);
  const [fetching, setFetching] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<TripFilter>("all");
  const [selectedTrip, setSelectedTrip] = useState<Trip | null>(null);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);

  useEffect(() => {
    if (authLoading || !user) {
      setTrips([]);
      return;
    }
    const ctrl = new AbortController();
    setFetching(true);
    setFetchError(null);
    apiFetch<{ data: ApiTrip[] }>("/trips?limit=100", { signal: ctrl.signal })
      .then((res) => setTrips((res.data ?? []).map(mapTrip)))
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setFetchError(err instanceof Error ? err.message : "Không tải được danh sách chuyến đi");
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setFetching(false);
      });
    return () => ctrl.abort();
  }, [user, authLoading]);

  // Đếm số lượng theo trạng thái thực tế
  const counts = useMemo(() => {
    let detailed = 0;
    let draft = 0;
    let pub = 0;
    trips.forEach((t) => {
      if (t.activityCount > 0) detailed++;
      else draft++;
      if (t.isPublic) pub++;
    });
    return { all: trips.length, detailed, draft, public: pub };
  }, [trips]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return trips.filter((t) => {
      const matchQ =
        !q ||
        t.title.toLowerCase().includes(q) ||
        t.destination.toLowerCase().includes(q);

      let matchFilter = true;
      if (statusFilter === "detailed") matchFilter = t.activityCount > 0;
      else if (statusFilter === "draft") matchFilter = t.activityCount === 0;
      else if (statusFilter === "public") matchFilter = t.isPublic;

      return matchQ && matchFilter;
    });
  }, [trips, query, statusFilter]);

  async function handleDelete(id: string) {
    const ok = await confirmModal({
      title: "Xác nhận xóa lịch trình",
      message: "Bạn có chắc chắn muốn xóa lịch trình này? Mọi thông tin và hoạt động đã lên kế hoạch sẽ bị xóa vĩnh viễn.",
      type: "danger",
      confirmText: "Xóa lịch trình",
      cancelText: "Hủy bỏ",
    });
    if (!ok) return;

    try {
      await apiFetch(`/trips/${id}`, { method: "DELETE" });
      setTrips((prev) => prev.filter((t) => t.id !== id));
      if (selectedTrip?.id === id) {
        setSelectedTrip(null);
      }
    } catch (err) {
      await alertModal({
        title: "Xóa thất bại",
        message: err instanceof Error ? err.message : "Xóa thất bại — vui lòng thử lại sau.",
        type: "danger",
      });
    }
  }

  async function handleShare(trip: Trip) {
    const nextPublic = !trip.isPublic;
    try {
      const res = await apiFetch<{
        data: { isPublic: boolean; shareUrl: string | null };
      }>(`/trips/${trip.id}/share`, {
        method: "PATCH",
        json: { isPublic: nextPublic },
      });
      setTrips((prev) =>
        prev.map((t) =>
          t.id === trip.id
            ? {
                ...t,
                isPublic: res.data.isPublic,
                shareSlug: res.data.shareUrl
                  ? res.data.shareUrl.split("/").pop() ?? null
                  : t.shareSlug,
              }
            : t
        )
      );
      if (selectedTrip && selectedTrip.id === trip.id) {
        setSelectedTrip((prev) =>
          prev
            ? {
                ...prev,
                isPublic: res.data.isPublic,
                shareSlug: res.data.shareUrl
                  ? res.data.shareUrl.split("/").pop() ?? null
                  : prev.shareSlug,
              }
            : null
        );
      }
      if (res.data.isPublic && res.data.shareUrl && navigator.clipboard) {
        navigator.clipboard
          .writeText(`${window.location.origin}${res.data.shareUrl}`)
          .catch(() => undefined);
        await alertModal({
          title: "Đã bật chia sẻ",
          message: "Lịch trình đã được chuyển sang chế độ công khai. Liên kết chia sẻ đã được sao chép vào bộ nhớ tạm.",
          type: "success",
        });
      } else if (!res.data.isPublic) {
        await alertModal({
          title: "Đã tắt chia sẻ",
          message: "Lịch trình đã được chuyển về chế độ riêng tư.",
          type: "info",
        });
      }
    } catch (err) {
      await alertModal({
        title: "Lỗi trạng thái",
        message: err instanceof Error ? err.message : "Không đổi được trạng thái chia sẻ.",
        type: "danger",
      });
    }
  }

  const totalBudget = filtered.reduce((s, t) => s + t.budget, 0);
  const totalDays = trips.reduce((s, t) => s + t.days, 0);

  if (authLoading) {
    return (
      <div className="min-h-screen bg-slate-50">
        <SiteHeader active="/my-trips" />
        <main className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
          <div className="card flex items-center justify-center gap-3 px-6 py-12 text-sm text-slate-500">
            <span className="h-5 w-5 animate-spin rounded-full border-2 border-brand-600 border-t-transparent" />
            Đang kiểm tra thông tin tài khoản…
          </div>
        </main>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-slate-50">
        <SiteHeader active="/my-trips" />
        <main className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
          <div className="card mx-auto mt-8 max-w-md p-8 sm:p-10 text-center shadow-sm">
            <h1 className="flex items-center justify-center gap-2.5 text-xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
              <span className="text-brand-600">
                <IconRoute size={24} />
              </span>
              Đăng nhập để xem Chuyến đi của bạn
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-slate-600 [text-wrap:pretty]">
              Mọi kế hoạch du lịch đã lưu được đồng bộ với tài khoản,
              giúp bạn dễ dàng xem lại và tiếp tục chỉnh sửa bất cứ khi&nbsp;nào.
            </p>
            <div className="mt-6 flex items-center justify-center gap-3">
              <Link href="/login?next=/my-trips" className="btn btn-primary !px-5">
                Đăng nhập ngay
              </Link>
              <Link href="/" className="btn btn-secondary">
                Lập lịch trình
              </Link>
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <SiteHeader active="/my-trips" />

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 flex-1 w-full">
        {/* Header trang */}
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="mb-1.5">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700 shadow-2xs">
                <IconSparkles size={12} className="text-brand-600" />
                Nhật ký hành trình
              </span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl [text-wrap:balance]">
              Chuyến đi của tôi
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Quản lý các chuyến đi đã tạo, xem lại chi tiết và chia sẻ với bạn bè.
            </p>
          </div>

          {/* Nút hành động */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setIsCreateModalOpen(true)}
              className="btn btn-primary !py-2 text-xs sm:text-sm inline-flex items-center gap-1.5 shadow-xs"
            >
              <IconPlus size={15} />
              Tự tạo lịch trình
            </button>
            <Link
              href="/"
              className="btn btn-secondary !py-2 text-xs sm:text-sm inline-flex items-center gap-1.5"
            >
              <IconSparkles size={15} />
              Lập bằng AI
            </Link>
          </div>
        </div>

        {/* Thẻ thống kê tổng quan (Dashboard stats) */}
        {trips.length > 0 && (
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="card p-4">
              <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                Tổng chuyến đi
              </p>
              <p className="mt-1 text-xl font-bold text-slate-900">
                {trips.length}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">kế hoạch đã lưu</p>
            </div>
            <div className="card p-4">
              <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                Tổng ngày du lịch
              </p>
              <p className="mt-1 text-xl font-bold text-brand-600">
                {totalDays}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">ngày trải nghiệm</p>
            </div>
            <div className="card p-4">
              <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                Ngân sách dự kiến
              </p>
              <p className="mt-1 text-xl font-bold text-emerald-600 truncate">
                {formatVND(totalBudget)}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">tổng ước tính</p>
            </div>
            <div className="card p-4">
              <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                Chế độ chia sẻ
              </p>
              <p className="mt-1 text-xl font-bold text-slate-900">
                {trips.filter((t) => t.isPublic).length}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">lịch trình công khai</p>
            </div>
          </div>
        )}

        {/* Thanh công cụ: Bộ lọc trạng thái & Tìm kiếm */}
        <div className="mt-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-200/80 pb-4">
          {/* Bộ lọc tab trạng thái */}
          <div
            role="tablist"
            aria-label="Lọc theo trạng thái"
            className="inline-flex items-center gap-1.5 overflow-x-auto rounded-2xl border border-slate-200/90 bg-slate-100/90 p-1.5 no-scrollbar shadow-2xs max-w-full"
          >
            {(
              [
                ["all", "Tất cả", counts.all],
                ["detailed", "Có lịch trình", counts.detailed],
                ["draft", "Chờ lên lịch", counts.draft],
                ["public", "Đã chia sẻ", counts.public],
              ] as Array<[TripFilter, string, number]>
            ).map(([value, label, count]) => {
              const active = statusFilter === value;
              return (
                <button
                  key={value}
                  role="tab"
                  aria-selected={active}
                  onClick={() => setStatusFilter(value)}
                  className={`flex items-center gap-2 whitespace-nowrap rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-all ${
                    active
                      ? "bg-white text-slate-900 shadow-xs ring-1 ring-slate-900/5 font-bold"
                      : "text-slate-600 hover:text-slate-900 hover:bg-white/60"
                  }`}
                >
                  <span>{label}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums transition-colors ${
                      active
                        ? value === "detailed"
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200/60"
                          : value === "draft"
                          ? "bg-amber-50 text-amber-700 border border-amber-200/60"
                          : value === "public"
                          ? "bg-sky-50 text-sky-700 border border-sky-200/60"
                          : "bg-brand-50 text-brand-700 border border-brand-200/60"
                        : "bg-slate-200/80 text-slate-600"
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Ô tìm kiếm */}
          <div className="relative w-full md:w-80 shrink-0">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
              <IconSearch size={15} />
            </span>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm theo tên hoặc điểm đến…"
              aria-label="Tìm chuyến đi"
              className="field !w-full !pl-9 !py-2 text-xs sm:text-sm !bg-white border-slate-200 shadow-2xs rounded-xl"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 text-xs"
              >
                ✕
              </button>
            )}
          </div>
        </div>

        {/* Lỗi tải dữ liệu */}
        {fetchError && (
          <p
            role="alert"
            className="mt-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            {fetchError}
          </p>
        )}

        {/* Lưới thẻ chuyến đi */}
        {filtered.length > 0 ? (
          <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((trip) => (
              <TripCard
                key={trip.id}
                trip={trip}
                onSelect={(t) => setSelectedTrip(t)}
                onDelete={handleDelete}
                onShare={handleShare}
              />
            ))}
          </div>
        ) : (
          <div className="card mt-8 flex flex-col items-center gap-3 border-dashed px-6 py-16 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
              <IconRoute size={28} />
            </span>
            <h2 className="text-lg font-bold text-slate-900">
              {trips.length === 0
                ? "Chưa có chuyến đi nào được lưu"
                : "Không tìm thấy chuyến đi phù hợp"}
            </h2>
            <p className="max-w-sm text-sm leading-relaxed text-slate-500">
              {trips.length === 0
                ? "Bạn có thể bắt đầu tạo lịch trình mới ngay bằng trợ lý AI."
                : "Hãy thử tìm kiếm với từ khóa khác hoặc xóa bộ lọc."}
            </p>
            <div className="mt-3 flex gap-2">
              {trips.length > 0 && (
                <button
                  onClick={() => {
                    setQuery("");
                    setStatusFilter("all");
                  }}
                  className="btn btn-secondary text-xs"
                >
                  Xóa bộ lọc
                </button>
              )}
              <Link href="/" className="btn btn-primary text-xs">
                <IconPlus size={15} />
                Lên lịch trình mới
              </Link>
            </div>
          </div>
        )}
      </main>

      {/* Modal xem chi tiết */}
      {selectedTrip && (
        <TripDetailModal
          trip={selectedTrip}
          onClose={() => setSelectedTrip(null)}
          onShare={handleShare}
        />
      )}

      {/* Modal tự tạo lịch trình mới thủ công */}
      <CreateTripModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
      />
    </div>
  );
}

function TripCard({
  trip,
  onSelect,
  onDelete,
  onShare,
}: {
  trip: Trip;
  onSelect: (trip: Trip) => void;
  onDelete: (id: string) => void;
  onShare: (trip: Trip) => void;
}) {
  const activityCount =
    trip.raw.itineraryDays?.reduce((acc, d) => acc + (d.items?.length || 0), 0) || 0;

  return (
    <article className="card group overflow-hidden transition-all duration-200 hover:-translate-y-1 hover:shadow-lift flex flex-col justify-between border-slate-200">
      <div>
        {/* Banner ảnh thành phố có overlay */}
        <div
          onClick={() => onSelect(trip)}
          className="relative h-40 overflow-hidden cursor-pointer select-none bg-slate-800"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={trip.coverImage}
            alt={trip.destination}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105 opacity-85"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-900/30 to-transparent" />

          {/* Badge trạng thái & Nút share trên ảnh */}
          <div className="absolute top-3 inset-x-3 flex items-start justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold backdrop-blur-md shadow-xs ${
                  trip.activityCount > 0
                    ? "bg-emerald-600/95 text-white"
                    : "bg-amber-600/95 text-white"
                }`}
              >
                {trip.activityCount > 0
                  ? `${trip.activityCount} hoạt động`
                  : "Chờ lên lịch"}
              </span>

              <span
                className={`rounded-full px-2 py-0.5 text-[10.5px] font-medium backdrop-blur-md shadow-xs ${
                  trip.isPublic
                    ? "bg-sky-500/95 text-white"
                    : "bg-black/45 text-slate-200"
                }`}
              >
                {trip.isPublic ? "🌐 Công khai" : "🔒 Riêng tư"}
              </span>
            </div>

            <button
              type="button"
              aria-label={trip.isPublic ? "Đang chia sẻ công khai" : "Chia sẻ công khai"}
              title={
                trip.isPublic
                  ? "Đang công khai — bấm để tắt chia sẻ"
                  : "Chia sẻ công khai (bấm để copy link)"
              }
              onClick={(e) => {
                e.stopPropagation();
                onShare(trip);
              }}
              className={`rounded-full p-1.5 backdrop-blur-md transition-colors ${
                trip.isPublic
                  ? "bg-emerald-500 text-white ring-2 ring-white/60"
                  : "bg-black/35 text-white hover:bg-black/55"
              }`}
            >
              <IconLink size={14} />
            </button>
          </div>

          {/* Tiêu đề & Điểm đến */}
          <div className="absolute bottom-3 inset-x-3 text-white">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-brand-200 flex items-center gap-1">
              <IconPin size={11} /> {trip.destination}
            </p>
            <h3 className="truncate text-base font-bold drop-shadow-sm group-hover:text-brand-200 transition-colors">
              {trip.title}
            </h3>
          </div>
        </div>

        {/* Thông số chuyến đi */}
        <div className="p-4">
          <dl className="grid grid-cols-2 gap-y-2.5 text-xs">
            <div>
              <dt className="text-slate-500 font-medium">Thời lượng</dt>
              <dd className="mt-0.5 font-bold text-slate-800 flex items-center gap-1">
                <IconCalendar size={12} className="text-slate-500" />
                {trip.days}N {trip.nights}Đ ({activityCount} điểm)
              </dd>
            </div>
            <div>
              <dt className="text-slate-500 font-medium">Số người</dt>
              <dd className="mt-0.5 font-bold text-slate-800 flex items-center gap-1">
                <IconUsers size={12} className="text-slate-500" />
                {trip.people} người
              </dd>
            </div>
            <div>
              <dt className="text-slate-500 font-medium">Ngày tạo</dt>
              <dd className="mt-0.5 text-slate-600 font-medium">
                {formatDateVN(trip.date)}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500 font-medium">Tổng ngân sách</dt>
              <dd className="mt-0.5 font-bold text-brand-600 truncate">
                {formatVND(trip.budget)}
              </dd>
            </div>
          </dl>

          {/* Badge link chia sẻ nếu đang bật */}
          {trip.isPublic && trip.shareSlug && (
            <button
              type="button"
              onClick={() => {
                navigator.clipboard
                  ?.writeText(`${window.location.origin}/shared/${trip.shareSlug}`)
                  .then(() => alertModal({
                    title: "Sao chép thành công",
                    message: "Đã sao chép liên kết chia sẻ công khai vào bộ nhớ tạm.",
                    type: "success",
                  }))
                  .catch(() => undefined);
              }}
              className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 transition-colors hover:bg-emerald-100"
            >
              <IconLink size={12} />
              /shared/{trip.shareSlug} (Sao chép)
            </button>
          )}
        </div>
      </div>

      {/* Các nút hành động */}
      <div className="px-4 pb-4 pt-0">
        <div className="flex items-center gap-2 border-t border-slate-100 pt-3">
          <button
            type="button"
            onClick={() => onSelect(trip)}
            className="btn btn-secondary flex-1 !py-1.5 text-xs inline-flex items-center justify-center gap-1.5 font-semibold"
          >
            <IconEye size={14} />
            Xem chi tiết
          </button>

          <Link
            href={`/?tripId=${trip.id}`}
            title="Mở trong trang Lập kế hoạch để chỉnh sửa"
            className="btn btn-primary !py-1.5 !px-3 text-xs inline-flex items-center gap-1"
          >
            <IconEdit size={13} />
            Chỉnh sửa
          </Link>

          <button
            type="button"
            onClick={() => onDelete(trip.id)}
            aria-label={`Xóa lịch trình ${trip.title}`}
            title="Xóa lịch trình"
            className="flex items-center justify-center rounded-xl border border-slate-200 p-2 text-slate-500 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
          >
            <IconTrash size={15} />
          </button>
        </div>
      </div>
    </article>
  );
}

function TripDetailModal({
  trip,
  onClose,
  onShare,
}: {
  trip: Trip;
  onClose: () => void;
  onShare: (trip: Trip) => void;
}) {
  const days = trip.raw.itineraryDays ?? [];
  const totalActivities = days.reduce((acc, d) => acc + (d.items?.length || 0), 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm animate-fade-in"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-2xl bg-white shadow-2xl overflow-hidden animate-scale-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Modal */}
        <div className="flex items-start justify-between border-b border-slate-100 bg-slate-50/80 px-6 py-4">
          <div className="min-w-0 pr-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-brand-50 border border-brand-200 px-2.5 py-0.5 text-xs font-semibold text-brand-700">
                📍 {trip.destination}
              </span>
              <span className="rounded-full bg-slate-100 border border-slate-200 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                ⏱️ {trip.days} ngày {trip.nights} đêm
              </span>
              <span className="rounded-full bg-slate-100 border border-slate-200 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                👥 {trip.people} người
              </span>
            </div>
            <h2 className="mt-2 text-xl font-bold tracking-tight text-slate-900 truncate">
              {trip.title}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Tổng chi phí ước tính:{" "}
              <strong className="text-brand-600 text-sm">
                {formatVND(trip.budget)}
              </strong>{" "}
              · {totalActivities} hoạt động
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-slate-500 hover:bg-slate-200 hover:text-slate-700 transition-colors"
            aria-label="Đóng"
          >
            ✕
          </button>
        </div>

        {/* Danh sách các ngày */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {days.length === 0 ? (
            <div className="text-center py-12 text-slate-500 text-sm">
              Chưa có chi tiết hoạt động nào được lưu trong lịch trình này.
            </div>
          ) : (
            days.map((day) => {
              const dayCost =
                day.estimatedCostVnd ??
                (day.items ?? []).reduce(
                  (s, it) => s + (it.includedInPackage ? 0 : it.estimatedCostVnd || 0),
                  0
                );

              return (
                <section
                  key={day.dayIndex}
                  className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-2xs"
                >
                  <div className="flex items-center justify-between bg-slate-50 px-4 py-2.5 border-b border-slate-100">
                    <span className="text-sm font-bold text-slate-900">
                      Ngày {day.dayIndex}
                    </span>
                    <span className="text-xs font-semibold text-slate-600">
                      Chi phí ngày:{" "}
                      <span className="text-brand-600">{formatVND(dayCost)}</span>
                    </span>
                  </div>

                  <div className="divide-y divide-slate-100 p-2">
                    {(day.items ?? []).length === 0 ? (
                      <p className="p-3 text-xs text-slate-500 italic text-center">
                        Không có hoạt động nào được lưu cho ngày này.
                      </p>
                    ) : (
                      day.items.map((item, idx) => {
                        const catKey = (item.category || item.place?.category || "ACTIVITY").toUpperCase();
                        const tag = CATEGORY_TAG[catKey] ?? CATEGORY_TAG.ACTIVITY;
                        const placeName = item.place?.name;
                        const title = item.title || placeName || "Hoạt động";
                        const desc = item.description || (item.place?.address ? `Địa chỉ: ${item.place.address}` : "");

                        return (
                          <div
                            key={idx}
                            className="flex items-start gap-3 p-3 hover:bg-slate-50/70 transition-colors rounded-lg"
                          >
                            <span className="mt-0.5 shrink-0 font-mono text-xs font-semibold text-slate-500 bg-slate-100 px-2 py-1 rounded">
                              {item.startTime || "Linh hoạt"}
                            </span>

                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold border ${tag.chip}`}>
                                  <span>{tag.icon}</span>
                                  {tag.label}
                                </span>
                                <h4 className="text-sm font-bold text-slate-900">
                                  {title}
                                </h4>
                              </div>

                              {desc && (
                                <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                                  {desc}
                                </p>
                              )}

                              {item.place?.address && item.place.address !== desc && (
                                <p className="mt-0.5 text-[11px] text-slate-500 flex items-center gap-1">
                                  <IconPin size={11} className="text-slate-500 shrink-0" />
                                  <span className="truncate">{item.place.address}</span>
                                </p>
                              )}
                            </div>

                            <div className="shrink-0 text-right">
                              <span className="text-xs font-bold text-slate-700">
                                {item.includedInPackage ? (
                                  <span className="text-[11px] text-slate-500 font-normal">Đã gồm trong phòng</span>
                                ) : item.estimatedCostVnd && item.estimatedCostVnd > 0 ? (
                                  formatVND(item.estimatedCostVnd)
                                ) : (
                                  <span className="text-emerald-600">Miễn phí</span>
                                )}
                              </span>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </section>
              );
            })
          )}
        </div>

        {/* Footer Modal */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/80 px-6 py-4">
          <button
            type="button"
            onClick={() => onShare(trip)}
            className="btn btn-secondary !py-2 text-xs sm:text-sm inline-flex items-center gap-1.5"
          >
            <IconLink size={14} />
            {trip.isPublic ? "Sao chép link chia sẻ" : "Bật chia sẻ công khai"}
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="btn btn-secondary !py-2 text-xs sm:text-sm"
            >
              Đóng
            </button>
            <Link
              href={`/?tripId=${trip.id}`}
              className="btn btn-primary !py-2 text-xs sm:text-sm inline-flex items-center gap-1.5 font-semibold"
            >
              <IconEdit size={15} />
              Chỉnh sửa trong Lập kế hoạch
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
