"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import SiteHeader from "../../components/SiteHeader";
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
  /** 6 ô màu đại diện cho thẻ (thay ảnh bìa). */
  palette: [string, string];
}

const INITIAL_TRIPS: Trip[] = [
  {
    id: "trip-1",
    title: "Khám phá Đà Nẵng — Hội An",
    destination: "Đà Nẵng",
    days: 3,
    nights: 2,
    budget: 5_000_000,
    date: "2026-10-15",
    status: "planned",
    palette: ["#4f46e5", "#818cf8"],
  },
  {
    id: "trip-2",
    title: "Nghỉ dưỡng cuối tuần Đà Lạt",
    destination: "Đà Lạt",
    days: 4,
    nights: 3,
    budget: 8_500_000,
    date: "2026-11-20",
    status: "draft",
    palette: ["#059669", "#34d399"],
  },
  {
    id: "trip-3",
    title: "Food tour Sài Gòn",
    destination: "TP. Hồ Chí Minh",
    days: 2,
    nights: 1,
    budget: 2_000_000,
    date: "2026-12-05",
    status: "planned",
    palette: ["#ea580c", "#fb923c"],
  },
];

/**
 * Danh sách chuyến đi đã lưu.
 * Hiện dùng state cục bộ — backend đã có sẵn CRUD ở `/api/trips`
 * (tripController: list/create/update/delete) nên chỉ cần thay phần fetch.
 */
export default function MyTripsPage() {
  const [trips, setTrips] = useState<Trip[]>(INITIAL_TRIPS);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<Status | "all">("all");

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

  function handleDelete(id: string) {
    if (window.confirm("Bạn có chắc chắn muốn xóa lịch trình này?")) {
      setTrips((prev) => prev.filter((t) => t.id !== id));
    }
  }

  const totalBudget = filtered.reduce((s, t) => s + t.budget, 0);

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
              {trips.length} lịch trình · tổng ngân sách{" "}
              <span className="font-semibold text-slate-900">
                {formatVND(trips.reduce((s, t) => s + t.budget, 0))}
              </span>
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

        {/* Lưới thẻ */}
        {filtered.length > 0 ? (
          <>
            <div className="mt-7 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {filtered.map((trip) => (
                <TripCard key={trip.id} trip={trip} onDelete={handleDelete} />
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
}: {
  trip: Trip;
  onDelete: (id: string) => void;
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
            aria-label="Sao chép liên kết"
            title="Sao chép liên kết"
            className="rounded-full bg-white/20 p-1.5 text-white transition-colors hover:bg-white/35"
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

        <div className="mt-5 flex gap-2 border-t border-slate-100 pt-4">
          <Link href="/" className="btn btn-secondary flex-1 !py-2 text-[13px]">
            Xem chi tiết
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
