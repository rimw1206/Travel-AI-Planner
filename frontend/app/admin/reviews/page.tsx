"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import AdminTable, { type Column } from "../../../components/AdminTable";
import { apiFetch } from "../../../lib/auth";
import {
  IconStarFilled,
  IconShield,
  IconCheck,
  IconAlert,
} from "../../../components/Icons";
import { formatDateVN } from "../../../lib/format";
import { StarRating } from "../../../components/PlaceCard";
import type { PlaceReview } from "../../../lib/types";

type Filter = "all" | "pending" | "approved" | "rejected";

/** Review + tên địa điểm do GET /api/admin/reviews trả về */
type AdminReview = PlaceReview & { placeName?: string };

const STATUS_STYLE: Record<
  PlaceReview["status"],
  { label: string; chip: string }
> = {
  approved: { label: "Đã duyệt", chip: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  pending: { label: "Chờ duyệt", chip: "bg-amber-50 text-amber-700 border-amber-200" },
  rejected: { label: "Từ chối", chip: "bg-rose-50 text-rose-700 border-rose-200" },
};

/**
 * Duyệt đánh giá — /admin/reviews
 *
 * Dữ liệu thật từ `GET /api/admin/reviews`; duyệt/từ chối qua
 * `PATCH /api/admin/reviews/:id/status` (cần role ADMIN).
 */
export default function AdminReviewsPage() {
  const [rows, setRows] = useState<AdminReview[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [notice, setNotice] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    const ctrl = new AbortController();
    setLoading(true);
    apiFetch<{ data: AdminReview[] }>("/admin/reviews", {
      signal: ctrl.signal,
    })
      .then((res) => setRows(res.data ?? []))
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setLoadError(
          err instanceof Error ? err.message : "Không tải được danh sách đánh giá",
        );
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setLoading(false);
      });
    return () => ctrl.abort();
  }, []);

  function flash(text: string, type: "success" | "error" = "success") {
    setNotice({ type, text });
    setTimeout(() => setNotice(null), 4000);
  }

  async function setStatus(id: string, status: PlaceReview["status"]) {
    try {
      await apiFetch(`/admin/reviews/${id}/status`, {
        method: "PATCH",
        json: { status: status.toUpperCase() },
      });
      setRows((prev) =>
        prev.map((r) => (r.id === id ? { ...r, status } : r)),
      );
      flash(
        `Đã ${status === "approved" ? "duyệt" : status === "rejected" ? "từ chối" : "gửi lại"} đánh giá.`,
      );
    } catch (err) {
      flash(
        err instanceof Error ? err.message : "Cập nhật trạng thái thất bại",
        "error",
      );
    }
  }

  async function approveAll() {
    const pendingIds = rows
      .filter((r) => r.status === "pending")
      .map((r) => r.id);
    if (pendingIds.length === 0) return;
    try {
      await Promise.all(
        pendingIds.map((id) =>
          apiFetch(`/admin/reviews/${id}/status`, {
            method: "PATCH",
            json: { status: "APPROVED" },
          }),
        ),
      );
      setRows((prev) =>
        prev.map((r) =>
          pendingIds.includes(r.id) ? { ...r, status: "approved" } : r,
        ),
      );
      flash(`Đã duyệt ${pendingIds.length} đánh giá.`);
    } catch (err) {
      flash(
        err instanceof Error ? err.message : "Duyệt tất cả thất bại",
        "error",
      );
    }
  }

  const filtered =
    filter === "all" ? rows : rows.filter((r) => r.status === filter);

  const counts = {
    all: rows.length,
    pending: rows.filter((r) => r.status === "pending").length,
    approved: rows.filter((r) => r.status === "approved").length,
    rejected: rows.filter((r) => r.status === "rejected").length,
  };

  const placeName = (r: AdminReview) => r.placeName ?? r.placeId;

  const columns: Column<AdminReview>[] = [
    {
      key: "user",
      header: "Người đánh giá",
      sortValue: (r) => r.userName,
      render: (r) => (
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-100 text-[11px] font-bold text-brand-700">
            {r.userName.slice(0, 1).toUpperCase()}
          </span>
          <div className="min-w-0">
            <p className="truncate font-medium text-slate-900">{r.userName}</p>
            <p className="truncate text-xs text-slate-500">
              {placeName(r)}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: "rating",
      header: "Điểm",
      align: "right",
      sortValue: (r) => r.rating,
      render: (r) => (
        <span className="inline-flex items-center gap-1.5">
          <StarRating value={r.rating} size={11} />
          <span className="tabular-nums text-slate-700">{r.rating}</span>
        </span>
      ),
    },
    {
      key: "comment",
      header: "Nội dung",
      render: (r) => (
        <p className="line-clamp-2 max-w-md text-[13px] leading-relaxed text-slate-600">
          {r.comment || <span className="italic text-slate-400">trống</span>}
        </p>
      ),
    },
    {
      key: "date",
      header: "Ngày",
      sortValue: (r) => r.createdAt,
      hideOnMobile: true,
      render: (r) => (
        <span className="text-xs tabular-nums text-slate-500">
          {formatDateVN(r.createdAt)}
        </span>
      ),
    },
    {
      key: "status",
      header: "Trạng thái",
      sortValue: (r) => r.status,
      render: (r) => (
        <span
          className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${STATUS_STYLE[r.status].chip}`}
        >
          {STATUS_STYLE[r.status].label}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow text-brand-600">Kiểm duyệt</p>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900">
            Đánh giá
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {loading
              ? "Đang tải danh sách…"
              : `${counts.pending} chờ duyệt · ${counts.approved} đã duyệt`}
          </p>
        </div>

        {counts.pending > 0 && (
          <button onClick={approveAll} className="btn btn-primary">
            <IconCheck size={16} />
            Duyệt tất cả ({counts.pending})
          </button>
        )}
      </div>

      {/* Bộ lọc trạng thái */}
      <div
        role="tablist"
        aria-label="Lọc trạng thái"
        className="flex flex-wrap gap-2"
      >
        {(
          [
            ["all", "Tất cả"],
            ["pending", "Chờ duyệt"],
            ["approved", "Đã duyệt"],
            ["rejected", "Từ chối"],
          ] as Array<[Filter, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            role="tab"
            aria-selected={filter === key}
            onClick={() => setFilter(key)}
            className={`rounded-full border px-3.5 py-1.5 text-[13px] font-medium transition-colors ${
              filter === key
                ? "border-brand-600 bg-brand-600 text-white"
                : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
            }`}
          >
            {label}
            <span
              className={`ml-1.5 rounded-full px-1.5 py-0.5 text-[11px] ${
                filter === key
                  ? "bg-white/25 text-white"
                  : "bg-slate-100 text-slate-500"
              }`}
            >
              {counts[key]}
            </span>
          </button>
        ))}
      </div>

      {loadError && (
        <p
          role="alert"
          className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700"
        >
          <IconAlert size={15} />
          {loadError} — hãy kiểm tra backend và đăng nhập bằng tài khoản admin.
        </p>
      )}

      {notice && (
        <p
          role="status"
          className={`flex items-center gap-2 rounded-lg border px-4 py-2.5 text-sm ${
            notice.type === "error"
              ? "border-red-200 bg-red-50 text-red-700"
              : "border-brand-200 bg-brand-50 text-brand-800"
          }`}
        >
          <IconShield size={15} />
          {notice.text}
        </p>
      )}

      {/* Bảng */}
      <AdminTable
        rows={filtered}
        columns={columns}
        rowKey={(r) => r.id}
        searchPlaceholder="Tìm theo người đánh giá, địa điểm…"
        searchFn={(r, q) =>
          r.userName.toLowerCase().includes(q) ||
          (r.comment ?? "").toLowerCase().includes(q) ||
          placeName(r).toLowerCase().includes(q)
        }
        emptyTitle="Không có đánh giá nào"
        emptyDesc="Thử đổi bộ lọc trạng thái."
        toolbar={
          filtered.some((r) => r.status === "pending") ? (
            <span className="flex items-center gap-1.5 text-xs font-medium text-amber-600">
              <IconAlert size={13} />
              {filtered.filter((r) => r.status === "pending").length} cần duyệt
            </span>
          ) : null
        }
        footer={
          <span className="flex items-center gap-1.5">
            <IconStarFilled size={12} />
            Dữ liệu thật từ GET /api/admin/reviews — trạng thái ghi qua PATCH
            /api/admin/reviews/:id/status
          </span>
        }
      />

      {/* Hành động hàng loạt cho hàng chờ duyệt */}
      {counts.pending > 0 && filter !== "approved" && (
        <section className="card p-5" aria-labelledby="batch-h">
          <h2
            id="batch-h"
            className="text-[15px] font-semibold text-slate-900"
          >
            Duyệt từng mục
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Các đánh giá đang chờ kiểm duyệt.
          </p>

          <ul className="mt-4 space-y-3">
            {rows
              .filter((r) => r.status === "pending")
              .map((r) => (
                <li
                  key={r.id}
                  className="rounded-xl border border-slate-200 p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900">
                          {r.userName}
                        </span>
                        <StarRating value={r.rating} size={11} />
                        <span className="text-xs text-slate-400">
                          {placeName(r)}
                        </span>
                      </div>
                      <p className="mt-1.5 text-[13px] leading-relaxed text-slate-600">
                        {r.comment}
                      </p>
                    </div>

                    <div className="flex shrink-0 gap-2">
                      <button
                        onClick={() => setStatus(r.id, "approved")}
                        className="btn btn-primary !py-1.5 !px-3 !text-[12.5px]"
                      >
                        <IconCheck size={14} />
                        Duyệt
                      </button>
                      <button
                        onClick={() => setStatus(r.id, "rejected")}
                        className="btn btn-secondary !py-1.5 !px-3 !text-[12.5px] hover:!border-rose-300 hover:!text-rose-600"
                      >
                        Từ chối
                      </button>
                      <Link
                        href="/discover"
                        className="btn btn-ghost !py-1.5 !px-3 !text-[12.5px]"
                      >
                        Xem
                      </Link>
                    </div>
                  </div>
                </li>
              ))}
          </ul>
        </section>
      )}
    </div>
  );
}
