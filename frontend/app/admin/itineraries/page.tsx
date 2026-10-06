"use client";

import { useState } from "react";
import AdminTable, { type Column } from "../../../components/AdminTable";
import {
  IconRoute,
  IconPlus,
  IconWallet,
  IconUsers,
  IconCalendar,
} from "../../../components/Icons";
import { MOCK_ITINERARIES, type AdminItinerary } from "../../../lib/mockAdmin";
import { formatVND, formatDateVN } from "../../../lib/format";
import type { AdminItinerary as Itin } from "../../../lib/mockAdmin";

/**
 * Quản lý lịch trình — /admin/itineraries
 *
 * CRUD khớp `GET/POST/PUT/PATCH/DELETE /api/trips`
 * (xem tripController.ts). Lưu ý: `updateTripWeights` và
 * `updateTripStatus` hiện là stub — schema thiếu field tương ứng.
 */
export default function AdminItinerariesPage() {
  const [rows, setRows] = useState<AdminItinerary[]>(MOCK_ITINERARIES);
  const [notice, setNotice] = useState<string | null>(null);

  function flash(msg: string) {
    setNotice(msg);
    setTimeout(() => setNotice(null), 3000);
  }

  function handleDelete(r: Itin) {
    if (!window.confirm(`Xóa lịch trình "${r.title}"?`)) return;
    setRows((prev) => prev.filter((x) => x.id !== r.id));
    flash(`Đã xóa "${r.title}" (mock).`);
  }

  const totalBudget = rows.reduce((s, r) => s + (r.totalBudgetVnd ?? 0), 0);
  const drafts = rows.filter((r) => r.itemCounts === 0).length;

  const columns: Column<Itin>[] = [
    {
      key: "title",
      header: "Lịch trình",
      sortValue: (r) => r.title,
      render: (r) => (
        <div>
          <p className="font-medium text-slate-900">{r.title}</p>
          <p className="mt-0.5 text-xs text-slate-500">{r.city}</p>
        </div>
      ),
    },
    {
      key: "user",
      header: "Người tạo",
      sortValue: (r) => r.userName,
      hideOnMobile: true,
      render: (r) => <span className="text-slate-600">{r.userName}</span>,
    },
    {
      key: "duration",
      header: "Thời lượng",
      align: "right",
      sortValue: (r) => r.days,
      hideOnMobile: true,
      render: (r) => (
        <span className="tabular-nums text-slate-700">
          {r.days}N / {r.days - 1}Đ
        </span>
      ),
    },
    {
      key: "people",
      header: "Người",
      align: "right",
      sortValue: (r) => r.people,
      hideOnMobile: true,
      render: (r) => (
        <span className="tabular-nums text-slate-700">{r.people}</span>
      ),
    },
    {
      key: "budget",
      header: "Ngân sách",
      align: "right",
      sortValue: (r) => r.totalBudgetVnd ?? 0,
      render: (r) =>
        r.totalBudgetVnd ? (
          <span className="tabular-nums text-slate-700">
            {formatVND(r.totalBudgetVnd)}
          </span>
        ) : (
          <span className="text-xs italic text-slate-400">chưa đặt</span>
        ),
    },
    {
      key: "items",
      header: "Hoạt động",
      align: "right",
      sortValue: (r) => r.itemCounts,
      render: (r) =>
        r.itemCounts === 0 ? (
          <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700">
            Bản nháp
          </span>
        ) : (
          <span className="tabular-nums text-slate-700">{r.itemCounts}</span>
        ),
    },
    {
      key: "created",
      header: "Tạo lúc",
      sortValue: (r) => r.createdAt,
      hideOnMobile: true,
      render: (r) => (
        <span className="text-xs tabular-nums text-slate-500">
          {formatDateVN(r.createdAt)}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow text-brand-600">Nội dung</p>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900">
            Lịch trình
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {rows.length} hành trình · {drafts} bản nháp
          </p>
        </div>

        <button
          onClick={() => flash("Tạo lịch trình nên chạy từ trang chính /.")}
          className="btn btn-primary"
        >
          <IconPlus size={16} />
          Tạo mới
        </button>
      </div>

      {/* Tóm tắt */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <SummaryCard
          icon={<IconRoute size={17} />}
          label="Tổng hành trình"
          value={rows.length.toString()}
        />
        <SummaryCard
          icon={<IconWallet size={17} />}
          label="Tổng ngân sách"
          value={formatVND(totalBudget)}
        />
        <SummaryCard
          icon={<IconCalendar size={17} />}
          label="Bản nháp"
          value={drafts.toString()}
          tone="warn"
        />
        <SummaryCard
          icon={<IconUsers size={17} />}
          label="Hoạt động trung bình"
          value={
            rows.length
              ? (
                  rows.reduce((s, r) => s + r.itemCounts, 0) / rows.length
                ).toFixed(1)
              : "0"
          }
        />
      </div>

      {notice && (
        <p
          role="status"
          className="flex items-center gap-2 rounded-lg border border-brand-200 bg-brand-50 px-4 py-2.5 text-sm text-brand-800"
        >
          <IconRoute size={15} />
          {notice}
        </p>
      )}

      {/* Bảng */}
      <AdminTable
        rows={rows}
        columns={columns}
        rowKey={(r) => r.id}
        searchPlaceholder="Tìm theo tên, thành phố, người tạo…"
        searchFn={(r, q) =>
          r.title.toLowerCase().includes(q) ||
          r.city.toLowerCase().includes(q) ||
          r.userName.toLowerCase().includes(q)
        }
        emptyTitle="Chưa có lịch trình"
        emptyDesc="Không có hành trình khớp với tìm kiếm."
        onDelete={handleDelete}
        footer={
          <span className="flex items-center gap-1.5">
            <IconRoute size={12} />
            GET / POST / PUT / DELETE{" "}
            <code className="rounded bg-slate-200/70 px-1 font-mono text-[11px]">
              /api/trips
            </code>{" "}
            — xem tripController.ts
          </span>
        }
      />
    </div>
  );
}

function SummaryCard({
  icon,
  label,
  value,
  tone = "neutral",
}: {
  icon: JSX.Element;
  label: string;
  value: string;
  tone?: "neutral" | "warn";
}) {
  return (
    <div className="card p-4">
      <span
        className={`flex h-8 w-8 items-center justify-center rounded-lg ${
          tone === "warn"
            ? "bg-amber-50 text-amber-600"
            : "bg-brand-50 text-brand-600"
        }`}
      >
        {icon}
      </span>
      <p className="mt-3 text-lg font-bold tabular-nums tracking-tight text-slate-900">
        {value}
      </p>
      <p className="mt-0.5 text-[11.5px] uppercase tracking-wide text-slate-400">
        {label}
      </p>
    </div>
  );
}
