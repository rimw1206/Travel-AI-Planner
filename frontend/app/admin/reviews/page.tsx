"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import AdminTable, { type Column } from "../../../components/AdminTable";
import { apiFetch } from "../../../lib/auth";
import {
  IconShield,
  IconCheck,
  IconAlert,
  IconX,
  IconEye,
  IconTrash,
} from "../../../components/Icons";
import { confirmModal } from "../../../components/AppDialog";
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

const QUICK_REJECTION_REASONS = [
  "Chứa ngôn từ thô tục, xúc phạm hoặc công kích cá nhân",
  "Nội dung quảng cáo, spam hoặc chứa liên kết ngoài",
  "Đánh giá sai lệch, không phản ánh đúng trải nghiệm địa điểm",
  "Nội dung hoặc hình ảnh không liên quan đến địa điểm này",
  "Spam nhiều đánh giá giống hệt nhau trong thời gian ngắn",
];

export default function AdminReviewsPage() {
  const [rows, setRows] = useState<AdminReview[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [notice, setNotice] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Modal từ chối review có lý do
  const [rejectingReview, setRejectingReview] = useState<AdminReview | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [submittingReject, setSubmittingReject] = useState(false);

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

  async function setStatus(id: string, status: PlaceReview["status"], reason?: string) {
    try {
      await apiFetch(`/admin/reviews/${id}/status`, {
        method: "PATCH",
        json: {
          status: status.toUpperCase(),
          reason: reason?.trim() || undefined,
        },
      });
      setRows((prev) =>
        prev.map((r) =>
          r.id === id ? { ...r, status, rejectionReason: reason?.trim() || null } : r
        )
      );
      if (status === "approved") {
        flash("Đã duyệt đánh giá và gửi thông báo chúc mừng tới du khách.");
      } else if (status === "rejected") {
        flash(`Đã từ chối đánh giá. Lý do đã được thông báo tự động tới du khách.`);
      } else {
        flash("Đã chuyển đánh giá về trạng thái chờ duyệt.");
      }
    } catch (err) {
      flash(
        err instanceof Error ? err.message : "Cập nhật trạng thái thất bại",
        "error"
      );
    }
  }

  // Mở modal từ chối
  function handleOpenRejectModal(r: AdminReview) {
    setRejectingReview(r);
    setRejectionReason(r.rejectionReason || QUICK_REJECTION_REASONS[0]);
  }

  // Xác nhận từ chối kèm lý do
  async function handleConfirmReject() {
    if (!rejectingReview) return;
    const reasonText = rejectionReason.trim() || QUICK_REJECTION_REASONS[0];
    setSubmittingReject(true);
    await setStatus(rejectingReview.id, "rejected", reasonText);
    setSubmittingReject(false);
    setRejectingReview(null);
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
          })
        )
      );
      setRows((prev) =>
        prev.map((r) =>
          pendingIds.includes(r.id) ? { ...r, status: "approved" } : r
        )
      );
      flash(`Đã duyệt đồng loạt ${pendingIds.length} đánh giá và gửi thông báo thành công.`);
    } catch (err) {
      flash(
        err instanceof Error ? err.message : "Duyệt tất cả thất bại",
        "error"
      );
    }
  }

  async function handleDeleteReview(r: AdminReview) {
    const ok = await confirmModal({
      title: "Xác nhận xóa đánh giá",
      message: `Bạn có chắc chắn muốn xóa vĩnh viễn đánh giá của "${r.userName}" về "${placeName(r)}" không?`,
      confirmText: "Xóa đánh giá",
      type: "danger",
    });
    if (!ok) return;

    try {
      await apiFetch(`/admin/reviews/${r.id}`, { method: "DELETE" });
      setRows((prev) => prev.filter((item) => item.id !== r.id));
      flash("Đã xóa đánh giá thành công.");
    } catch (err) {
      flash(
        err instanceof Error ? err.message : "Xóa đánh giá thất bại",
        "error"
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
            <Link
              href={`/discover/${r.placeId}`}
              target="_blank"
              className="truncate text-xs text-brand-600 hover:underline block"
            >
              📍 {placeName(r)}
            </Link>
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
          <span className="tabular-nums font-semibold text-slate-800">{r.rating}</span>
        </span>
      ),
    },
    {
      key: "comment",
      header: "Nội dung & Phản hồi",
      render: (r) => (
        <div className="max-w-md space-y-1">
          <p className="line-clamp-2 text-[13px] leading-relaxed text-slate-700">
            {r.comment || <span className="italic text-slate-400">Không có bình luận chữ</span>}
          </p>
          {r.status === "rejected" && r.rejectionReason && (
            <p className="text-[11.5px] text-rose-600 bg-rose-50 px-2 py-0.5 rounded border border-rose-200 inline-block">
              ⚠️ Lý do từ chối: <span className="font-medium">{r.rejectionReason}</span>
            </p>
          )}
        </div>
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
    {
      key: "actions",
      header: "Thao tác",
      align: "right",
      render: (r) => (
        <div className="flex items-center justify-end gap-1.5">
          {r.status !== "approved" && (
            <button
              type="button"
              onClick={() => setStatus(r.id, "approved")}
              className="rounded-lg p-1.5 text-emerald-600 hover:bg-emerald-50 transition-colors"
              title="Phê duyệt đánh giá này"
            >
              <IconCheck size={16} />
            </button>
          )}

          {r.status !== "rejected" && (
            <button
              type="button"
              onClick={() => handleOpenRejectModal(r)}
              className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 transition-colors"
              title="Từ chối đánh giá kèm lý do"
            >
              <IconX size={16} />
            </button>
          )}

          <Link
            href={`/discover/${r.placeId}`}
            target="_blank"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-brand-600 transition-colors"
            title="Xem địa điểm trên bản đồ"
          >
            <IconEye size={15} />
          </Link>

          <button
            type="button"
            onClick={() => handleDeleteReview(r)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition-colors"
            title="Xóa đánh giá này"
          >
            <IconTrash size={15} />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow text-brand-600">Kiểm duyệt nội dung</p>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900">
            Đánh giá địa điểm
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {loading
              ? "Đang tải danh sách…"
              : `${counts.pending} chờ duyệt · ${counts.approved} đã duyệt · ${counts.rejected} bị từ chối`}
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
                ? "border-brand-600 bg-brand-600 text-white shadow-sm"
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
          {loadError}
        </p>
      )}

      {notice && (
        <div
          role="status"
          className={`flex items-center justify-between rounded-lg border px-4 py-2.5 text-sm shadow-sm ${
            notice.type === "error"
              ? "border-red-200 bg-red-50 text-red-700"
              : "border-emerald-200 bg-emerald-50 text-emerald-800"
          }`}
        >
          <div className="flex items-center gap-2">
            <IconShield size={15} />
            {notice.text}
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-slate-400 hover:text-slate-600"
          >
            <IconX size={14} />
          </button>
        </div>
      )}

      {/* Bảng đánh giá */}
      <AdminTable
        rows={filtered}
        columns={columns}
        rowKey={(r) => r.id}
        searchPlaceholder="Tìm theo người đánh giá, địa điểm hoặc nội dung…"
        searchFn={(r, q) =>
          r.userName.toLowerCase().includes(q) ||
          (r.comment ?? "").toLowerCase().includes(q) ||
          placeName(r).toLowerCase().includes(q) ||
          (r.rejectionReason ?? "").toLowerCase().includes(q)
        }
        emptyTitle="Không có đánh giá nào"
        emptyDesc="Thử đổi bộ lọc trạng thái."
        toolbar={
          filtered.some((r) => r.status === "pending") ? (
            <span className="flex items-center gap-1.5 text-xs font-semibold text-amber-600 bg-amber-50 px-2.5 py-1 rounded-full border border-amber-200">
              <IconAlert size={13} />
              {filtered.filter((r) => r.status === "pending").length} cần duyệt
            </span>
          ) : null
        }
      />

      {/* Modal Nhập lý do từ chối đánh giá */}
      {rejectingReview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm animate-fade-in">
          <div className="card w-full max-w-lg overflow-hidden shadow-2xl">
            {/* Header Modal */}
            <div className="flex items-center justify-between border-b border-slate-100 bg-rose-50/70 px-5 py-4">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-rose-100 text-rose-600">
                  <IconAlert size={18} />
                </span>
                <div>
                  <h3 className="font-semibold text-slate-900">
                    Từ chối đánh giá của {rejectingReview.userName}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Địa điểm: {placeName(rejectingReview)} ({rejectingReview.rating} sao)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRejectingReview(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-600"
              >
                <IconX size={18} />
              </button>
            </div>

            {/* Nội dung đánh giá */}
            <div className="p-5 space-y-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 text-xs text-slate-600">
                <p className="font-semibold text-slate-700 mb-1">Nội dung đánh giá:</p>
                <p className="italic text-slate-800">
                  "{rejectingReview.comment || "(Đánh giá không có bình luận chữ)"}"
                </p>
              </div>

              {/* Lý do chọn nhanh */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wide mb-1.5">
                  Chọn lý do từ chối mẫu:
                </label>
                <div className="space-y-1.5">
                  {QUICK_REJECTION_REASONS.map((reason) => (
                    <button
                      key={reason}
                      type="button"
                      onClick={() => setRejectionReason(reason)}
                      className={`w-full text-left rounded-lg border px-3 py-2 text-xs transition-colors ${
                        rejectionReason === reason
                          ? "border-rose-300 bg-rose-50 text-rose-800 font-medium ring-1 ring-rose-200"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      {reason}
                    </button>
                  ))}
                </div>
              </div>

              {/* Ô tự gõ lý do */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wide mb-1">
                  Hoặc chỉnh sửa chi tiết lý do (du khách sẽ nhận được thông báo này):
                </label>
                <textarea
                  rows={3}
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  placeholder="Nhập lý do giải thích cho du khách tại sao đánh giá bị từ chối..."
                  className="w-full rounded-xl border border-slate-200 p-2.5 text-xs text-slate-800 focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-200"
                />
              </div>
            </div>

            {/* Footer Modal */}
            <div className="flex items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/50 px-5 py-3">
              <button
                type="button"
                onClick={() => setRejectingReview(null)}
                className="btn btn-secondary text-xs"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                disabled={submittingReject}
                onClick={handleConfirmReject}
                className="btn bg-rose-600 hover:bg-rose-700 text-white text-xs flex items-center gap-1.5"
              >
                <IconCheck size={14} />
                {submittingReject ? "Đang gửi..." : "Xác nhận & Bắn thông báo"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
