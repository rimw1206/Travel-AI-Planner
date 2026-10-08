"use client";

import { useEffect, useState } from "react";
import AdminTable, { type Column } from "../../../components/AdminTable";
import {
  IconUser,
  IconShield,
  IconUsers,
  IconTrend,
  IconAlert,
} from "../../../components/Icons";
import { type AdminUser } from "../../../lib/mockAdmin";
import { formatDateVN } from "../../../lib/format";
import { apiFetch } from "../../../lib/auth";

/**
 * Quản lý người dùng — /admin/users
 *
 * Dữ liệu thật từ `GET /api/admin/users`; đổi vai trò / khóa-mở khóa qua
 * `PATCH /api/admin/users/:id` (requireAdmin, không thể tự thao tác lên
 * chính mình). Trang không hỗ trợ xóa tài khoản — dùng khóa để giữ dữ liệu.
 */

/** Response GET /api/admin/users */
interface ApiUser {
  id: string;
  email: string;
  name: string | null;
  role: "USER" | "ADMIN";
  disabled: boolean;
  createdAt: string;
  trips: number;
  reviews: number;
  posts: number;
}

/** Ánh xạ API → shape bảng UI (giữ lowercase role + status như cũ) */
function mapUser(u: ApiUser): AdminUser {
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    role: u.role === "ADMIN" ? "admin" : "user",
    status: u.disabled ? "suspended" : "active",
    itineraryCount: u.trips,
    reviewCount: u.reviews,
    createdAt: u.createdAt,
  } as AdminUser;
}

export default function AdminUsersPage() {
  const [rows, setRows] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    const ctrl = new AbortController();
    setLoading(true);
    apiFetch<{ data: ApiUser[] }>("/admin/users", { signal: ctrl.signal })
      .then((res) => setRows((res.data ?? []).map(mapUser)))
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setLoadError(
          err instanceof Error ? err.message : "Không tải được danh sách người dùng",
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

  async function patchUser(u: AdminUser, body: { role?: "USER" | "ADMIN"; disabled?: boolean }) {
    try {
      const res = await apiFetch<{ data: ApiUser }>(`/admin/users/${u.id}`, {
        method: "PATCH",
        json: body,
      });
      const updated = mapUser(res.data);
      setRows((prev) => prev.map((x) => (x.id === u.id ? updated : x)));
      if (body.disabled !== undefined) {
        flash(
          `${body.disabled ? "Đã khóa" : "Đã mở khóa"} tài khoản "${u.name ?? u.email}".`,
        );
      } else {
        flash(`Đã đổi vai trò của "${u.name ?? u.email}" thành ${body.role === "ADMIN" ? "quản trị" : "thành viên"}.`);
      }
    } catch (err) {
      flash(
        err instanceof Error ? err.message : "Cập nhật thất bại",
        "error",
      );
      // Tải lại để hoàn tác thay đổi optimistic nếu có
      setRows((prev) => prev.map((x) => (x.id === u.id ? { ...u } : x)));
    }
  }

  function toggleStatus(u: AdminUser) {
    // Đang hoạt động → bấm để KHÓA (disabled=true); đang khóa → mở
    void patchUser(u, { disabled: u.status === "active" });
  }

  function changeRole(u: AdminUser, role: AdminUser["role"]) {
    void patchUser(u, { role: role === "admin" ? "ADMIN" : "USER" });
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
    },      {
        key: "status",
        header: "Trạng thái",
        sortValue: (u) => u.status,
        render: (u) => (
          <button
            type="button"
            onClick={() => toggleStatus(u)}
            aria-label={`${u.status === "active" ? "Khóa" : "Mở khóa"} tài khoản ${u.name ?? u.email}`}
            title={
              u.status === "active"
                ? "Khóa tài khoản — chặn đăng nhập, giữ dữ liệu"
                : "Mở khóa tài khoản"
            }
            className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-all hover:ring-2 hover:ring-slate-300 ${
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
          </button>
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
            {loading
              ? "Đang tải danh sách…"
              : `${rows.length} tài khoản · ${admins} quản trị · ${suspended} tạm khóa`}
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

      {/* Trạng thái phân quyền */}
      <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
        <span className="mt-0.5 shrink-0 text-emerald-600">
          <IconShield size={17} />
        </span>
        <div>
          <p className="text-sm font-semibold text-slate-900">
            Đã có phân quyền thật
          </p>
          <p className="mt-1 text-[13px] leading-relaxed text-slate-700">
            Toàn bộ endpoint quản trị yêu cầu <code className="rounded bg-white px-1 py-0.5 font-mono text-[11px]">role=ADMIN</code>;
            đổi vai trò và khóa tài khoản ghi thẳng vào database.
            Không hỗ trợ xóa tài khoản — dùng <strong>Khóa</strong> để chặn đăng nhập mà giữ dữ liệu.
          </p>
        </div>
      </div>

      {loadError && (
        <p
          role="alert"
          className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700"
        >
          <IconAlert size={15} />
          {loadError} — kiểm tra backend và đăng nhập bằng tài khoản admin.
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
        rows={rows}
        columns={columns}
        rowKey={(u) => u.id}
        searchPlaceholder="Tìm theo tên hoặc email…"
        searchFn={(u, q) =>
          (u.name ?? "").toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q)
        }
        emptyTitle={loading ? "Đang tải…" : "Không tìm thấy người dùng"}
        emptyDesc="Thử từ khóa khác."
        footer={
          <span className="flex items-center gap-1.5">
            <IconUser size={12} />
            Dữ liệu thật từ GET /api/admin/users — đổi vai trò / khóa qua
            PATCH /api/admin/users/:id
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
