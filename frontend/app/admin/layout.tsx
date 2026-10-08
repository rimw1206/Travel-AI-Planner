"use client";

import Link from "next/link";
import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import SiteHeader from "../../components/SiteHeader";
import { useAuth } from "../../lib/auth";
import {
  IconChart,
  IconDatabase,
  IconRoute,
  IconStarFilled,
  IconUser,
  IconSettings,
  IconShield,
  IconArrowLeft,
} from "../../components/Icons";

/**
 * Shell cho khu vực quản trị — sidebar + nội dung.
 * Guard: chưa đăng nhập → /login?next=…; đã đăng nhập nhưng không phải
 * ADMIN → về trang chủ. Backend cũng bảo vệ bằng `requireAdmin`.
 */

const NAV = [
  { href: "/admin", label: "Tổng quan", icon: IconChart, exact: true },
  { href: "/admin/places", label: "Địa điểm", icon: IconDatabase },
  { href: "/admin/itineraries", label: "Lịch trình", icon: IconRoute },
  { href: "/admin/reviews", label: "Đánh giá", icon: IconStarFilled },
  { href: "/admin/users", label: "Người dùng", icon: IconUser },
  { href: "/admin/settings", label: "Cấu hình", icon: IconSettings },
];

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading } = useAuth();
  const isAdmin = user?.role === "ADMIN";

  // Chặn truy cập khu vực quản trị khi chưa đăng nhập / không phải admin
  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace(`/login?next=${encodeURIComponent(pathname)}`);
    } else if (!isAdmin) {
      router.replace("/");
    }
  }, [loading, user, isAdmin, pathname, router]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-100">
        <SiteHeader />
        <main className="mx-auto max-w-7xl px-4 py-10">
          <div className="card px-6 py-8 text-sm text-slate-500">
            Đang kiểm tra quyền truy cập…
          </div>
        </main>
      </div>
    );
  }

  // Chưa có quyền → sắp redirect, không render nội dung admin
  if (!user || !isAdmin) return null;

  return (
    <div className="min-h-screen bg-slate-100">
      <SiteHeader />

      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-6 sm:px-6 lg:flex-row">
        {/* Sidebar */}
        <aside className="lg:w-60 lg:shrink-0">
          <div className="card overflow-hidden lg:sticky lg:top-24">
            {/* Đầu sidebar */}
            <div className="border-b border-slate-100 bg-slate-50/70 px-4 py-3.5">
              <p className="eyebrow flex items-center gap-1.5 text-brand-600">
                <IconShield size={12} />
                Quản trị viên
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Quản lý dữ liệu &amp; nội dung
              </p>
            </div>

            <nav
              className="flex gap-1 overflow-x-auto p-2 lg:flex-col lg:overflow-visible"
              aria-label="Điều hướng quản trị"
            >
              {NAV.map((item) => {
                const active = item.exact
                  ? pathname === item.href
                  : pathname.startsWith(item.href);
                const Icon = item.icon;

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={`flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                      active
                        ? "bg-brand-600 text-white shadow-sm"
                        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                    }`}
                  >
                    <Icon size={16} />
                    {item.label}
                  </Link>
                );
              })}
            </nav>

            {/* Phiên quản trị */}
            <div className="border-t border-slate-100 p-3">
              <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3">
                <span className="mt-0.5 shrink-0 text-emerald-600">
                  <IconShield size={14} />
                </span>
                <p className="text-[11.5px] leading-relaxed text-emerald-800">
                  Đang đăng nhập: {""}
                  <strong className="font-semibold">{user.email}</strong> — API
                  quản trị được bảo vệ bằng <code className="rounded bg-white/60 px-1 font-mono text-[10.5px]">requireAdmin</code>.
                </p>
              </div>

              <Link
                href="/"
                className="mt-3 flex items-center gap-1.5 text-xs font-medium text-slate-500 transition-colors hover:text-brand-600"
              >
                <IconArrowLeft size={13} />
                Về trang chính
              </Link>
            </div>
          </div>
        </aside>

        {/* Nội dung */}
        <main className="min-w-0 flex-1">{children}</main>
      </div>
    </div>
  );
}
