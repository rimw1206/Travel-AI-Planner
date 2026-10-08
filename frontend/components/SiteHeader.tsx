"use client";

import Link from "next/link";
import { useAuth } from "../lib/auth";
import {
  IconLogo,
  IconCompass,
  IconRoute,
  IconGlobe,
  IconBook,
  IconShield,
} from "./Icons";

type NavItem = {
  href: string;
  label: string;
  /** Nhãn rút gọn cho mobile (vừa 4 mục trên 390px). */
  short?: string;
  icon: (p: { size?: number }) => JSX.Element;
};

/** Điều hướng chính — 3 nhóm: Lập kế hoạch / Khám phá & Cộng đồng / Cá nhân. */
const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Tạo lịch trình", short: "Lên kế hoạch", icon: IconCompass },
  { href: "/discover", label: "Khám phá", short: "Khám phá", icon: IconGlobe },
  { href: "/community", label: "Cộng đồng", short: "Cộng đồng", icon: IconBook },
  { href: "/my-trips", label: "Chuyến đi của tôi", short: "Chuyến đi", icon: IconRoute },
];

/**
 * Navbar dùng chung cho mọi trang. Nhận `active` để đánh dấu trang hiện tại
 * và `variant` để đổi nền (solid trên trang nội dung, glass trên trang chủ).
 */
export default function SiteHeader({
  active,
  variant = "solid",
}: {
  active?: string;
  variant?: "solid" | "glass";
}) {
  const isGlass = variant === "glass";
  const { user, logout, loading } = useAuth();
  const isAdmin = user?.role === "ADMIN";

  return (
    <header
      className={
        isGlass
          ? "sticky top-0 z-40 border-b border-slate-200/70 bg-white/80 backdrop-blur-md"
          : "sticky top-0 z-40 border-b border-slate-200 bg-white"
      }
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        {/* Logo */}
        <Link
          href="/"
          className="group flex items-center gap-2.5 text-slate-900"
          aria-label="Travel AI Planner — trang chủ"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600 text-white shadow-sm transition-transform group-hover:-translate-y-0.5">
            <IconLogo size={19} />
          </span>
          <span className="flex flex-col leading-tight">
            <span className="text-[15px] font-bold tracking-tight">
              Travel AI Planner
            </span>
            <span className="eyebrow text-slate-400">
              Pipeline cố định
            </span>
          </span>
        </Link>

        {/* Điều hướng */}
        <nav className="hidden items-center gap-1 md:flex" aria-label="Điều hướng chính">
          {NAV_ITEMS.map((item) => {
            const isActive = active === item.href;
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  isActive
                    ? "bg-brand-50 text-brand-700"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <Icon size={16} />
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Hành động bên phải */}
        <div className="flex items-center gap-2">
          <Link
            href="/shared"
            className="hidden rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 xl:block"
          >
            Ví dụ chia sẻ
          </Link>
          {isAdmin && (
            <Link
              href="/admin"
              className="hidden items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-600 transition-colors hover:border-brand-200 hover:bg-brand-50 hover:text-brand-700 lg:flex"
            >
              <IconShield size={15} />
              Quản trị
            </Link>
          )}
          {!loading &&
            (user ? (
              <>
                <span
                  className="hidden items-center gap-2 rounded-lg bg-slate-100 px-2.5 py-1.5 sm:flex"
                  title={user.email}
                >
                  <span
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-600 text-[11px] font-bold text-white"
                    aria-hidden
                  >
                    {(user.name ?? user.email).slice(0, 1).toUpperCase()}
                  </span>
                  <span className="max-w-[130px] truncate text-sm font-medium text-slate-700">
                    {user.name ?? user.email}
                  </span>
                  {isAdmin && (
                    <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-700">
                      Admin
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  onClick={logout}
                  className="btn btn-secondary !py-2 !px-4"
                >
                  Đăng xuất
                </button>
              </>
            ) : (
              <Link href="/login" className="btn btn-primary !py-2 !px-4">
                Đăng nhập
              </Link>
            ))}
        </div>
      </div>

      {/* Điều hướng di động */}
      <nav
        className="scrollbar-slim flex items-center gap-1 overflow-x-auto border-t border-slate-100 px-3 py-2 md:hidden"
        aria-label="Điều hướng di động"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = active === item.href;
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive ? "page" : undefined}
              className={`flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-2 text-[12.5px] font-medium transition-colors ${
                isActive
                  ? "bg-brand-50 text-brand-700"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              <Icon size={15} />
              {item.short ?? item.label}
            </Link>
          );
        })}

        {isAdmin && (
          <Link
            href="/admin"
            className="flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-2 text-[12.5px] font-medium text-slate-500 transition-colors hover:bg-slate-100"
          >
            <IconShield size={15} />
            Quản trị
          </Link>
        )}
      </nav>
    </header>
  );
}
