"use client";

import { useState } from "react";
import AdminTable, { type Column } from "../../../components/AdminTable";
import {
  IconUser,
  IconShield,
  IconUsers,
  IconTrend,
} from "../../../components/Icons";
import { MOCK_USERS, type AdminUser } from "../../../lib/mockAdmin";
import { formatDateVN } from "../../../lib/format";

/**
 * Quản lý người dùng — /admin/users
 *
 * Model `User` có trong schema, nhưng backend CHƯA có userRoutes
 * (chỉ findFirst/create rải rác trong tripController/plannerController
 * để gắn itinerary). Cần thêm CRUD + auth trước khi dùng thật.
 */

export default function AdminUsersPage() {
  const [rows, setRows] = useState<AdminUser[]>(MOCK_USERS);
  const [notice, setNotice] = useState<string | null>(null);

  function flash(msg: string) {
    setNotice(msg);
    setTimeout(() => setNotice(null), 3000);
  }

  function toggleStatus(u: AdminUser) {
    const next = u.status === "active" ? "suspended" : "active";
    setRows((prev) =>
      prev.map((x) => (x.id === u.id ? { ...x, status: next } : x)),
    );
    flash(
      `${next === "active" ? "Kích hoạt" : "Tạm khóa"} "${u.name}" (mock).`,
    );
  }

  function changeRole(u: AdminUser, role: AdminUser["role"]) {
    setRows((prev) => prev.map((x) => (x.id === u.id ? { ...x, role } : x)));
    flash(`Đã đổi "${u.name}" thành ${role === "admin" ? "quản trị" : "thành viên"}.`);
  }

  const admins = rows.filter((r) => r.role === "admin").length;
  const suspended = rows.filter((r) => r.status === "suspended").length;
  const totalItineraries = rows.reduce((s, r) => s + r.itineraryCount, 0);

  const columns: Column<AdminUser>[] = [
    {
      key: "name",
      header: "Người dùng",
      sortValue: (u) => u.name ?? u.email,
      render: (u) => (
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-100 text-[11px] font-bold text-brand-700">
            {(u.name ?? u.email).slice(0, 1).toUpperCase()}
          </span>
          <div className="min-w-0">
            <p className="truncate font-medium text-slate-900">
              {u.name ?? "—"}
            </p>
            <p className="truncate text-xs text-slate-500">{u.email}</p>
          </div>
        </div>
      ),
    },
    {
      key: "role",
      header: "Vai trò",
      sortValue: (u) => u.role,
      render: (u) => (
        <select
          value={u.role}
          onChange={(e) => changeRole(u, e.target.value as AdminUser["role"])}
          aria-label={`Vai trò của ${u.name ?? u.email}`}
          className={`rounded-lg border px-2 py-1 text-[12px] font-medium transition-colors ${
            u.role === "admin"
              ? "border-brand-200 bg-brand-50 text-brand-700"
              : "border-slate-200 bg-white text-slate-600"
          }`}
        >
          <option value="user">Thành viên</option>
          <option value="admin">Quản trị</option>
        </select>
      ),
    },
    {
      key: "stats",
      header: "Hoạt động",
      align: "right",
      sortValue: (u) => u.itineraryCount,
      hideOnMobile: true,
      render: (u) => (
        <span className="tabular-nums text-slate-600">
          {u.itineraryCount} lịch · {u.reviewCount} đánh giá
        </span>
      ),
    },
    {
      key: "joined",
      header: "Tham gia",
      sortValue: (u) => u.createdAt,
      hideOnMobile: true,
      render: (u) => (
        <span className="text-xs tabular-nums text-slate-500">
          {formatDateVN(u.createdAt)}
        </span>
      ),
    },
    {
      key: "status",
      header: "Trạng thái",
      sortValue: (u) => u.status,
      render: (u) => (
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium ${
            u.status === "active"
              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
              : "border-rose-200 bg-rose-50 text-rose-700"
          }`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              u.status === "active" ? "bg-emerald-500" : "bg-rose-500"
            }`}
          />
          {u.status === "active" ? "Hoạt động" : "Tạm khóa"}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow text-brand-600">Tài khoản</p>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900">
            Người dùng
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {rows.length} tài khoản · {admins} quản trị · {suspended} tạm khóa
          </p>
        </div>
      </div>

      {/* Thống kê */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Metric
          icon={<IconUsers size={17} />}
          label="Tổng tài khoản"
          value={rows.length}
        />
        <Metric
          icon={<IconShield size={17} />}
          label="Quản trị viên"
          value={admins}
        />
        <Metric
          icon={<IconTrend size={17} />}
          label="Lịch trình đã tạo"
          value={totalItineraries}
        />
        <Metric
          icon={<IconUser size={17} />}
          label="Tạm khóa"
          value={suspended}
          tone={suspended > 0 ? "warn" : "neutral"}
        />
      </div>

      {/* Cảnh báo auth */}
      <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
        <span className="mt-0.5 shrink-0 text-amber-600">
          <IconShield size={17} />
        </span>
        <div>
          <p className="text-sm font-semibold text-slate-900">
            Chưa có hệ thống phân quyền
          </p>
          <p className="mt-1 text-[13px] leading-relaxed text-slate-700">
            Backend không có module auth, không có <code className="rounded bg-white px-1 py-0.5 font-mono text-[11px]">userRoutes</code>,
            và mọi request đều chạy dưới quyền của 1 user khuyết định
            (<code className="rounded bg-white px-1 py-0.5 font-mono text-[11px]">prisma.user.findFirst()</code>).
            Cần xây auth trước khi trang này có ý nghĩa vận hành.
          </p>
        </div>
      </div>

      {notice && (
        <p
          role="status"
          className="flex items-center gap-2 rounded-lg border border-brand-200 bg-brand-50 px-4 py-2.5 text-sm text-brand-800"
        >
          <IconShield size={15} />
          {notice}
        </p>
      )}

      {/* Bảng */}
      <AdminTable
        rows={rows}
        columns={columns}
        rowKey={(u) => u.id}
        searchPlaceholder="Tìm theo tên hoặc email…"
        searchFn={(u, q) =>
          (u.name ?? "").toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q)
        }
        emptyTitle="Không tìm thấy người dùng"
        emptyDesc="Thử từ khóa khác."
        onDelete={(u) => {
          if (!window.confirm(`Xóa tài khoản "${u.name}"?`)) return;
          setRows((prev) => prev.filter((x) => x.id !== u.id));
          flash(`Đã xóa "${u.name}" (mock).`);
        }}
        footer={
          <span className="flex items-center gap-1.5">
            <IconUser size={12} />
            Model <code className="rounded bg-slate-200/70 px-1 font-mono text-[11px]">User</code>{" "}
            đã có · chưa có route CRUD
          </span>
        }
      />
    </div>
  );
}

function Metric({
  icon,
  label,
  value,
  tone = "neutral",
}: {
  icon: JSX.Element;
  label: string;
  value: number;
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
      <p className="mt-3 text-2xl font-bold tabular-nums tracking-tight text-slate-900">
        {value}
      </p>
      <p className="mt-0.5 text-[11.5px] uppercase tracking-wide text-slate-400">
        {label}
      </p>
    </div>
  );
}
