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
  IconClock,
  IconPin,
  IconUsers,
} from "../../components/Icons";
import { formatVND, formatDateVN } from "../../lib/format";

type Status = "planned" | "draft";

interface Trip {
  id: string;
  title: string;
  destination: string;
  days: number;
  nights: number;
  people: number;
  budget: number;
  date: string;
  status: Status;
  isPublic: boolean;
  shareSlug: string | null;
  palette: [string, string];
  raw: ApiTrip;
}

const INITIAL_TRIPS: Trip[] = [];

/** Bảng màu gradient đại diện cho thẻ — chọn ổn định theo id */
const PALETTES: Array<[string, string]> = [
  ["#4f46e5", "#818cf8"],
  ["#059669", "#34d399"],
  ["#ea580c", "#fb923c"],
  ["#0891b2", "#22d3ee"],
  ["#9333ea", "#c084fc"],
  ["#be123c", "#fb7185"],
];

const CATEGORY_TAG: Record<string, { label: string; chip: string; icon: string }> = {
  HOTEL: { label: "Khách sạn", chip: "bg-blue-50 text-blue-700 border-blue-200", icon: "🏨" },
  RESTAURANT: { label: "Ẩm thực", chip: "bg-amber-50 text-amber-700 border-amber-200", icon: "🍲" },
  FOOD: { label: "Ăn uống", chip: "bg-orange-50 text-orange-700 border-orange-200", icon: "🍜" },
  ATTRACTION: { label: "Tham quan", chip: "bg-emerald-50 text-emerald-700 border-emerald-200", icon: "🏛️" },
  ACTIVITY: { label: "Hoạt động", chip: "bg-purple-50 text-purple-700 border-purple-200", icon: "🎯" },
  TRANSPORT: { label: "Di chuyển", chip: "bg-slate-100 text-slate-700 border-slate-200", icon: "🚗" },
};

function mapTrip(t: ApiTrip): Trip {
  const hash = [...t.id].reduce((s, c) => s + c.charCodeAt(0), 0);
  return {
    id: t.id,
    title: t.title,
    destination: t.city,
    days: t.days,
    nights: Math.max(t.days - 1, 0),
    people: t.people || 1,
    budget: t.totalBudgetVnd ?? 0,
    date: t.createdAt ? t.createdAt.slice(0, 10) : "",
    status: t.totalBudgetVnd ? "planned" : "draft",
    isPublic: Boolean(t.isPublic),
    shareSlug: t.shareSlug ?? null,
    palette: PALETTES[hash % PALETTES.length],
    raw: t,
  };
}

/**
 * Danh sách chuyến đi đã lưu — GET/DELETE /api/trips với token đăng nhập.
 * Lưu lại đầy đủ chi tiết và hỗ trợ xem lại chi tiết trực tiếp.
 */
export default function MyTripsPage() {
  const { user, loading: authLoading } = useAuth();
  const [trips, setTrips] = useState<Trip[]>(INITIAL_TRIPS);
  const [fetching, setFetching] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<Status | "all">("all");
  const [selectedTrip, setSelectedTrip] = useState<Trip | null>(null);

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

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return trips.filter((t) => {
      const matchQ =
        !q ||
        t.title.toLowerCase().includes(q) ||
        t.destination.toLowerCase().includes(q);
      const matchS = statusFilter === "all" || t.status === statusFilter;
      return matchQ && matchS;
    });
  }, [trips, query, statusFilter]);

  async function handleDelete(id: string) {
    if (!window.confirm("Bạn có chắc chắn muốn xóa lịch trình này?")) return;
    try {
      await apiFetch(`/trips/${id}`, { method: "DELETE" });
      setTrips((prev) => prev.filter((t) => t.id !== id));
      if (selectedTrip?.id === id) {
        setSelectedTrip(null);
      }
    } catch (err) {
      window.alert(err instanceof Error ? err.message : "Xóa thất bại — thử lại sau.");
    }
  }

  /** Bật/tắt chia sẻ — PATCH /trips/:id/share. */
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
        window.alert("Đã bật chia sẻ — liên kết đã được sao chép vào bộ nhớ tạm.");
      } else if (!res.data.isPublic) {
        window.alert("Đã tắt chia sẻ — liên kết không còn truy cập công khai.");
      }
    } catch (err) {
      window.alert(err instanceof Error ? err.message : "Không đổi được trạng thái chia sẻ.");
    }
  }

  const totalBudget = filtered.reduce((s, t) => s + t.budget, 0);

  if (authLoading) {
    return (
      <div className="min-h-screen bg-slate-50">
        <SiteHeader active="/my-trips" />
        <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
          <div className="card flex items-center gap-3 px-6 py-10 text-sm text-slate-500">
            Đang kiểm tra phiên đăng nhập…
          </div>
        </main>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-slate-50">
        <SiteHeader active="/my-trips" />
        <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
          <div className="card mx-auto mt-10 flex max-w-md flex-col items-center gap-4 px-6 py-14 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-50 text-brand-600">
              <IconRoute size={26} />
            </span>
            <h1 className="text-xl font-bold tracking-tight text-slate-900">
              Đăng nhập để xem chuyến đi của bạn
            </h1>
            <p className="max-w-sm text-sm leading-relaxed text-slate-500">
              Các lịch trình đã lưu được gắn với tài khoản — đăng nhập để đồng bộ
              trên mọi thiết bị và xem lại chi tiết bất cứ lúc nào.
            </p>
            <div className="flex gap-2">
              <Link href="/login?next=/my-trips" className="btn btn-primary">
                Đăng nhập
              </Link>
              <Link href="/" className="btn btn-secondary">
                Lên kế hoạch
              </Link>
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <SiteHeader active="/my-trips" />

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {/* Header + công cụ */}
        <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
          <div>
            <p className="eyebrow text-brand-600">Quản lý hành trình</p>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Chuyến đi của tôi
            </h1>
            <p className="mt-1.5 text-sm text-slate-600">
              {fetching
                ? "Đang tải danh sách…"
                : `${trips.length} lịch trình đã lưu · tổng ngân sách ${
                    trips.length > 0 ? formatVND(trips.reduce((s, t) => s + t.budget, 0)) : formatVND(0)
                  }`}
            </p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            {/* Tìm kiếm */}
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
                <IconSearch size={16} />
              </span>
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Tìm theo tên hoặc điểm đến…"
                aria-label="Tìm chuyến đi"
                className="field !w-full !pl-9 sm:!w-64"
              />
            </div>

            {/* Lọc trạng thái */}
            <div
              role="group"
              aria-label="Lọc theo trạng thái"
              className="flex rounded-lg border border-slate-200 bg-slate-100 p-1"
            >
              {(
                [
                  ["all", "Tất cả"],
                  ["planned", "Đã chốt"],
                  ["draft", "Nháp"],
                ] as Array<[Status | "all", string]>
              ).map(([value, label]) => (
                <button
                  key={value}
                  onClick={() => setStatusFilter(value)}
                  aria-pressed={statusFilter === value}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-all ${
                    statusFilter === value
                      ? "bg-white text-brand-700 shadow-sm"
                      : "text-slate-500 hover:text-slate-700"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <Link href="/" className="btn btn-primary">
              <IconPlus size={16} />
              Tạo mới
            </Link>
          </div>
        </div>

        {/* Lỗi tải dữ liệu */}
        {fetchError && (
          <p
            role="alert"
            className="mt-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            {fetchError}
          </p>
        )}

        {/* Lưới thẻ chuyến đi */}
        {filtered.length > 0 ? (
          <>
            <div className="mt-7 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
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

            <p className="mt-6 text-center text-xs text-slate-400">
              Hiển thị {filtered.length}/{trips.length} · ngân sách đang lọc{" "}
              {formatVND(totalBudget)}
            </p>
          </>
        ) : (
          /* Empty state */
          <div className="card mt-7 flex flex-col items-center gap-3 border-dashed px-6 py-16 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-slate-100 text-slate-400">
              <IconRoute size={26} />
            </span>
            <h2 className="text-lg font-semibold text-slate-900">
              Không tìm thấy lịch trình nào
            </h2>
            <p className="max-w-sm text-sm leading-relaxed text-slate-500">
              {trips.length === 0
                ? "Bạn chưa có chuyến đi nào được lưu. Bắt đầu tạo lịch trình ngay."
                : "Không có chuyến đi khớp với từ khóa hoặc bộ lọc hiện tại."}
            </p>
            <div className="mt-2 flex gap-2">
              {trips.length > 0 && (
                <button
                  onClick={() => {
                    setQuery("");
                    setStatusFilter("all");
                  }}
                  className="btn btn-secondary"
                >
                  Xóa bộ lọc
                </button>
              )}
              <Link href="/" className="btn btn-primary">
                <IconPlus size={16} />
                Tạo lịch trình mới
              </Link>
            </div>
          </div>
        )}
      </main>

      {/* Modal xem lại chi tiết lịch trình đầy đủ */}
      {selectedTrip && (
        <TripDetailModal
          trip={selectedTrip}
          onClose={() => setSelectedTrip(null)}
          onShare={handleShare}
        />
      )}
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
  const isPlanned = trip.status === "planned";
  const activityCount =
    trip.raw.itineraryDays?.reduce((acc, d) => acc + (d.items?.length || 0), 0) || 0;

  return (
    <article className="card group overflow-hidden transition-all hover:shadow-lift flex flex-col justify-between">
      <div>
        {/* Banner gradient đại diện */}
        <div
          onClick={() => onSelect(trip)}
          className="relative flex h-32 flex-col justify-between p-4 cursor-pointer select-none"
          style={{
            background: `linear-gradient(135deg, ${trip.palette[0]} 0%, ${trip.palette[1]} 100%)`,
          }}
        >
          <div className="flex items-start justify-between gap-2">
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ${
                isPlanned
                  ? "bg-white/95 text-brand-700 ring-white/50"
                  : "bg-white/95 text-amber-700 ring-white/50"
              }`}
            >
              {isPlanned ? "Đã chốt" : "Bản nháp"}
            </span>

            <button
              type="button"
              aria-label={trip.isPublic ? "Tắt chia sẻ công khai" : "Chia sẻ công khai"}
              title={
                trip.isPublic
                  ? "Đang công khai — bấm để tắt chia sẻ"
                  : "Chia sẻ công khai (bấm để copy link)"
              }
              onClick={(e) => {
                e.stopPropagation();
                onShare(trip);
              }}
              className={`rounded-full p-1.5 transition-colors ${
                trip.isPublic
                  ? "bg-white text-emerald-600 ring-2 ring-white/60"
                  : "bg-white/20 text-white hover:bg-white/35"
              }`}
            >
              <IconLink size={15} />
            </button>
          </div>

          <h2 className="truncate text-lg font-bold text-white drop-shadow-sm group-hover:underline">
            {trip.title}
          </h2>
        </div>

        {/* Thông số chuyến đi */}
        <div className="p-5">
          <dl className="grid grid-cols-2 gap-y-3 text-sm">
            <div>
              <dt className="eyebrow text-slate-400">Điểm đến</dt>
              <dd className="mt-0.5 font-medium text-slate-900">
                {trip.destination}
              </dd>
            </div>
            <div>
              <dt className="eyebrow text-slate-400">Thời lượng</dt>
              <dd className="mt-0.5 font-medium text-slate-900">
                {trip.days}N {trip.nights}Đ ({activityCount} hoạt động)
              </dd>
            </div>
            <div>
              <dt className="eyebrow text-slate-400">Ngày tạo</dt>
              <dd className="mt-0.5 flex items-center gap-1.5 font-medium text-slate-900">
                <IconCalendar size={13} className="text-slate-400" />
                {formatDateVN(trip.date)}
              </dd>
            </div>
            <div>
              <dt className="eyebrow text-slate-400">Ngân sách</dt>
              <dd className="mt-0.5 flex items-center gap-1.5 font-semibold text-brand-600">
                <IconWallet size={13} />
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
                  .then(() => window.alert("Đã sao chép liên kết chia sẻ."))
                  .catch(() => undefined);
              }}
              className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-100"
            >
              <IconLink size={13} />
              /shared/{trip.shareSlug} — bấm để copy link
            </button>
          )}
        </div>
      </div>

      {/* Các nút hành động */}
      <div className="px-5 pb-5 pt-0">
        <div className="flex gap-2 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={() => onSelect(trip)}
            className="btn btn-secondary flex-1 !py-2 text-[13px] inline-flex items-center justify-center gap-1.5 font-semibold"
          >
            <IconEye size={15} />
            Xem chi tiết
          </button>

          <Link
            href={`/?tripId=${trip.id}`}
            title="Mở trong trang Lập kế hoạch để chỉnh sửa"
            className="btn btn-ghost !p-2 text-slate-500 hover:text-brand-600 hover:bg-brand-50 rounded-lg border border-slate-200"
          >
            <IconEdit size={16} />
          </Link>

          <button
            type="button"
            onClick={() => onDelete(trip.id)}
            aria-label={`Xóa lịch trình ${trip.title}`}
            title="Xóa lịch trình"
            className="flex items-center justify-center rounded-lg border border-slate-200 p-2 text-slate-400 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
          >
            <IconTrash size={16} />
          </button>
        </div>
      </div>
    </article>
  );
}

/** Modal xem chi tiết đầy đủ của chuyến đi đã lưu */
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
            className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 transition-colors"
            aria-label="Đóng"
          >
            ✕
          </button>
        </div>

        {/* Nội dung chi tiết các ngày */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {days.length === 0 ? (
            <div className="text-center py-12 text-slate-400 text-sm">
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
                  {/* Header ngày */}
                  <div className="flex items-center justify-between bg-slate-50 px-4 py-2.5 border-b border-slate-100">
                    <span className="text-sm font-bold text-slate-900">
                      Ngày {day.dayIndex}
                    </span>
                    <span className="text-xs font-semibold text-slate-600">
                      Chi phí ngày:{" "}
                      <span className="text-brand-600">{formatVND(dayCost)}</span>
                    </span>
                  </div>

                  {/* Danh sách các hoạt động trong ngày */}
                  <div className="divide-y divide-slate-100 p-2">
                    {(day.items ?? []).length === 0 ? (
                      <p className="p-3 text-xs text-slate-400 italic text-center">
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
                            {/* Thời gian */}
                            <span className="mt-0.5 shrink-0 font-mono text-xs font-semibold text-slate-500 bg-slate-100 px-2 py-1 rounded">
                              {item.startTime || "Linh hoạt"}
                            </span>

                            {/* Chi tiết hoạt động */}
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
                                <p className="mt-0.5 text-[11px] text-slate-400 flex items-center gap-1">
                                  <IconPin size={11} className="text-slate-400 shrink-0" />
                                  <span className="truncate">{item.place.address}</span>
                                </p>
                              )}
                            </div>

                            {/* Chi phí của hoạt động */}
                            <div className="shrink-0 text-right">
                              <span className="text-xs font-bold text-slate-700">
                                {item.includedInPackage ? (
                                  <span className="text-[11px] text-slate-400 font-normal">Đã gồm trong phòng</span>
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

        {/* Footer Modal với nút hành động */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/80 px-6 py-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onShare(trip)}
              className="btn btn-secondary !py-2 text-xs sm:text-sm inline-flex items-center gap-1.5"
            >
              <IconLink size={14} />
              {trip.isPublic ? "Sao chép link chia sẻ" : "Bật chia sẻ công khai"}
            </button>
          </div>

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
