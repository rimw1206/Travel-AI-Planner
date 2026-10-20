"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import SiteHeader from "../../components/SiteHeader";
import { apiFetch, useAuth } from "../../lib/auth";
import {
  IconSearch,
  IconPlus,
  IconTrash,
  IconLink,
  IconCalendar,
  IconWallet,
  IconRoute,
} from "../../components/Icons";
import { formatVND, formatDateVN } from "../../lib/format";

type Status = "planned" | "draft";

interface Trip {
  id: string;
  title: string;
  destination: string;
  days: number;
  nights: number;
  budget: number;
  date: string;
  status: Status;
  /** Trạng thái chia sẻ công khai (link /shared/:slug) */
  isPublic: boolean;
  shareSlug: string | null;
  /** 6 ô màu đại diện cho thẻ (thay ảnh bìa). */
  palette: [string, string];
}

const INITIAL_TRIPS: Trip[] = [];

/** Response GET /api/trips — subset của model Itinerary backend */
interface ApiItinerary {
  id: string;
  title: string;
  city: string;
  days: number;
  totalBudgetVnd: number | null;
  createdAt: string;
  isPublic?: boolean;
  shareSlug?: string | null;
}

/** Bảng màu gradient đại diện cho thẻ — chọn ổn định theo id */
const PALETTES: Array<[string, string]> = [
  ["#4f46e5", "#818cf8"],
  ["#059669", "#34d399"],
  ["#ea580c", "#fb923c"],
  ["#0891b2", "#22d3ee"],
  ["#9333ea", "#c084fc"],
  ["#be123c", "#fb7185"],
];

function mapTrip(t: ApiItinerary): Trip {
  const hash = [...t.id].reduce((s, c) => s + c.charCodeAt(0), 0);
  return {
    id: t.id,
    title: t.title,
    destination: t.city,
    days: t.days,
    nights: Math.max(t.days - 1, 0),
    budget: t.totalBudgetVnd ?? 0,
    date: t.createdAt.slice(0, 10),
    // Backend chưa có field status — có ngân sách coi như "Đã chốt"
    status: t.totalBudgetVnd ? "planned" : "draft",
    isPublic: Boolean(t.isPublic),
    shareSlug: t.shareSlug ?? null,
    palette: PALETTES[hash % PALETTES.length],
  };
}

/**
 * Danh sách chuyến đi đã lưu — GET/DELETE /api/trips với token đăng nhập.
 * Chưa đăng nhập → CTA dẫn tới trang login.
 */
export default function MyTripsPage() {
  const { user, loading: authLoading } = useAuth();
  const [trips, setTrips] = useState<Trip[]>(INITIAL_TRIPS);
  const [fetching, setFetching] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<Status | "all">("all");

  useEffect(() => {
    if (authLoading || !user) {
      setTrips([]);
      return;
    }
    const ctrl = new AbortController();
    setFetching(true);
    setFetchError(null);
    apiFetch<{ data: ApiItinerary[] }>("/trips?limit=100", { signal: ctrl.signal })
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
    } catch (err) {
      window.alert(err instanceof Error ? err.message : "Xóa thất bại — thử lại sau.");
    }
  }

  /** Bật/tắt chia sẻ — PATCH /trips/:id/share. Bật xong copy link cho ngay. */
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
      if (res.data.isPublic && res.data.shareUrl && navigator.clipboard) {
        navigator.clipboard
          .writeText(`${window.location.origin}${res.data.shareUrl}`)
          .catch(() => undefined);
        window.alert("Đã bật chia sẻ — liên kết đã được sao chép vào bộ nhớ tạm.");
      } else if (!res.data.isPublic) {
        window.alert("Đã tắt chia sẻ — liên kết không còn truy cập được.");
      }
    } catch (err) {
      window.alert(err instanceof Error ? err.message : "Không đổi được trạng thái chia sẻ.");
    }
  }

  const totalBudget = filtered.reduce((s, t) => s + t.budget, 0);

  // Đang kiểm tra phiên — tránh chớp nháy dữ liệu sai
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

  // Chưa đăng nhập — dẫn tới trang login rồi quay lại đây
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
              trên mọi thiết bị.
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
                : `${trips.length} lịch trình · tổng ngân sách ${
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

        {/* Lưới thẻ */}
        {filtered.length > 0 ? (
          <>
            <div className="mt-7 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {filtered.map((trip) => (
                <TripCard
                  key={trip.id}
                  trip={trip}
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
                ? "Bạn chưa có chuyến đi nào. Bắt đầu lên kế hoạch ngay."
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
                Tạo lịch trình
              </Link>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

function TripCard({
  trip,
  onDelete,
  onShare,
}: {
  trip: Trip;
  onDelete: (id: string) => void;
  onShare: (trip: Trip) => void;
}) {
  const isPlanned = trip.status === "planned";

  return (
    <article className="card group overflow-hidden transition-shadow hover:shadow-lift">
      {/* Ảnh bìa gradient (thay placeholder ảnh thật) */}
      <div
        className="relative flex h-32 flex-col justify-between p-4"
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
            aria-label={trip.isPublic ? "Tắt chia sẻ công khai" : "Chia sẻ công khai"}
            title={
              trip.isPublic
                ? "Đang công khai — bấm để tắt chia sẻ"
                : "Chia sẻ công khai (bấm để copy link)"
            }
            onClick={() => onShare(trip)}
            className={`rounded-full p-1.5 transition-colors ${
              trip.isPublic
                ? "bg-white text-emerald-600 ring-2 ring-white/60"
                : "bg-white/20 text-white hover:bg-white/35"
            }`}
          >
            <IconLink size={15} />
          </button>
        </div>

        <h2 className="truncate text-lg font-bold text-white drop-shadow-sm">
          {trip.title}
        </h2>
      </div>

      {/* Thông tin */}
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
              {trip.days}N {trip.nights}Đ
            </dd>
          </div>
          <div>
            <dt className="eyebrow text-slate-400">Khởi hành</dt>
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

        {/* Trạng thái chia sẻ — copy link /shared/:slug */}
        {trip.isPublic && trip.shareSlug && (
          <button
            onClick={() => {
              navigator.clipboard
                ?.writeText(`${window.location.origin}/shared/${trip.shareSlug}`)
                .then(() => window.alert("Đã sao chép liên kết chia sẻ."))
                .catch(() => undefined);
            }}
            className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-100"
          >
            <IconLink size={13} />
            /shared/{trip.shareSlug} — bấm để copy
          </button>
        )}

        <div className="mt-5 flex gap-2 border-t border-slate-100 pt-4">
          <Link
            href={
              trip.isPublic && trip.shareSlug
                ? `/shared/${trip.shareSlug}`
                : `/?tripId=${trip.id}`
            }
            className="btn btn-secondary flex-1 !py-2 text-[13px]"
          >
            {trip.isPublic && trip.shareSlug ? "Xem bản chia sẻ" : "Xem chi tiết"}
          </Link>
          <button
            onClick={() => onDelete(trip.id)}
            aria-label={`Xóa lịch trình ${trip.title}`}
            title="Xóa lịch trình"
            className="flex items-center justify-center rounded-lg border border-slate-200 px-3 text-slate-400 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
          >
            <IconTrash size={16} />
          </button>
        </div>
      </div>
    </article>
  );
}
