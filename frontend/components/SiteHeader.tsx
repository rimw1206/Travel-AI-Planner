"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useAuth } from "../lib/auth";
import {
  IconLogo,
  IconCompass,
  IconRoute,
  IconGlobe,
  IconBook,
  IconShield,
  IconSparkles,
  IconChevronDown,
  IconLogOut,
  IconUser,
} from "./Icons";

type NavItem = {
  href: string;
  label: string;
  short?: string;
  icon: (p: { size?: number; className?: string }) => JSX.Element;
};

/** Điều hướng chính của ứng dụng */
const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Tạo lịch trình", short: "Lên kế hoạch", icon: IconCompass },
  { href: "/discover", label: "Khám phá", short: "Khám phá", icon: IconGlobe },
  { href: "/community", label: "Cộng đồng", short: "Cộng đồng", icon: IconBook },
  { href: "/my-trips", label: "Chuyến đi của tôi", short: "Chuyến đi", icon: IconRoute },
];

/**
 * Thanh toolbar / header chính dùng chung cho toàn bộ website.
 * - Hiển thị logo & slogan phù hợp
 * - Điều hướng trung tâm với hiệu ứng tab rõ ràng
 * - Menu người dùng tiện lợi với dropdown quản lý tài khoản & phân quyền
 * - Hỗ trợ responsive mobile tinh tế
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
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // Đóng dropdown khi click ra ngoài hoặc bấm Escape
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setUserMenuOpen(false);
      }
    }
    if (userMenuOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      document.addEventListener("keydown", handleKeyDown);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [userMenuOpen]);

  const userName = user?.name || user?.email?.split("@")[0] || "Người dùng";
  const userInitial = userName.charAt(0).toUpperCase();

  return (
    <header
      className={`sticky top-0 z-40 w-full transition-colors ${
        isGlass
          ? "border-b border-slate-200/80 bg-white/85 backdrop-blur-md shadow-xs"
          : "border-b border-slate-200 bg-white shadow-xs"
      }`}
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        {/* 1. Logo & Brand */}
        <Link
          href="/"
          className="group flex items-center gap-2.5 text-slate-900 transition-opacity hover:opacity-90"
          aria-label="Travel AI Planner — Trang chủ"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-tr from-brand-700 via-brand-600 to-indigo-500 text-white shadow-sm ring-1 ring-brand-500/20 transition-transform duration-200 group-hover:scale-105">
            <IconLogo size={20} />
          </span>
          <span className="flex flex-col leading-tight">
            <span className="text-[15.5px] font-bold tracking-tight text-slate-900">
              Travel AI Planner
            </span>
            <span className="text-[11px] font-medium tracking-wide text-brand-600 sm:text-slate-500">
              Trợ lý du lịch AI
            </span>
          </span>
        </Link>

        {/* 2. Thanh điều hướng chính (Desktop Navigation Toolbar) */}
        <nav
          className="hidden items-center gap-1.5 rounded-full border border-slate-200/80 bg-slate-100/70 p-1 md:flex"
          aria-label="Điều hướng chính"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = active === item.href;
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={`flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[13.5px] font-medium transition-all ${
                  isActive
                    ? "bg-white text-brand-700 shadow-xs ring-1 ring-slate-200/60 font-semibold"
                    : "text-slate-600 hover:bg-white/60 hover:text-slate-900"
                }`}
              >
                <Icon
                  size={15}
                  className={isActive ? "text-brand-600" : "text-slate-500"}
                />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* 3. Khu vực hành động bên phải (Toolbar Actions) */}
        <div className="flex items-center gap-2.5">
          {/* Quick CTA nếu không ở trang chủ */}
          {active !== "/" && (
            <Link
              href="/"
              className="hidden items-center gap-1.5 rounded-lg border border-brand-200 bg-brand-50/80 px-3 py-1.5 text-xs font-semibold text-brand-700 transition-colors hover:bg-brand-100/80 lg:inline-flex"
            >
              <IconSparkles size={14} className="text-brand-600" />
              Lập lịch trình
            </Link>
          )}

          {/* Trạng thái đăng nhập & User Menu */}
          {!loading &&
            (user ? (
              <div className="relative" ref={menuRef}>
                <button
                  type="button"
                  onClick={() => setUserMenuOpen((prev) => !prev)}
                  aria-expanded={userMenuOpen}
                  aria-haspopup="menu"
                  className={`flex items-center gap-2 rounded-full border p-1 pl-1.5 pr-2.5 transition-all ${
                    userMenuOpen
                      ? "border-brand-400 bg-brand-50/50 ring-2 ring-brand-100"
                      : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50"
                  }`}
                >
                  <span
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-600 to-indigo-600 text-xs font-bold text-white shadow-xs"
                    aria-hidden
                  >
                    {userInitial}
                  </span>
                  <span className="max-w-[110px] truncate text-xs font-semibold text-slate-800 sm:max-w-[140px]">
                    {userName}
                  </span>
                  {isAdmin && (
                    <span className="hidden rounded-full bg-amber-100 px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-amber-800 sm:inline-block">
                      Admin
                    </span>
                  )}
                  <IconChevronDown
                    size={13}
                    className={`text-slate-500 transition-transform duration-200 ${
                      userMenuOpen ? "rotate-180 text-brand-600" : ""
                    }`}
                  />
                </button>

                {/* Dropdown Menu */}
                {userMenuOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 mt-2 w-64 origin-top-right rounded-2xl border border-slate-200 bg-white p-2 shadow-xl ring-1 ring-black/5 animate-in fade-in zoom-in-95 duration-150 z-50"
                  >
                    {/* User Info Header */}
                    <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-600 to-indigo-600 text-sm font-bold text-white shadow-xs">
                        {userInitial}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold text-slate-900">
                          {userName}
                        </p>
                        <p className="truncate text-[11px] text-slate-500">
                          {user.email}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          {isAdmin ? (
                            <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-1.5 py-0.5 text-[11px] font-semibold text-amber-800">
                              <IconShield size={10} /> Quản trị viên
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-md bg-brand-100 px-1.5 py-0.5 text-[11px] font-semibold text-brand-800">
                              <IconUser size={10} /> Thành viên
                            </span>
                          )}

                          {user.isEmailVerified ? (
                            <span className="inline-flex items-center gap-0.5 rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 border border-emerald-200">
                              ✓ Đã xác thực
                            </span>
                          ) : (
                            <Link
                              href="/profile"
                              onClick={() => setUserMenuOpen(false)}
                              className="inline-flex items-center gap-0.5 rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 border border-amber-200 hover:bg-amber-100"
                              title="Bấm để xác thực email"
                            >
                              ⚠️ Chưa xác thực
                            </Link>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Navigation Links inside Dropdown */}
                    <div className="mt-2 space-y-0.5 border-t border-slate-100 pt-2 text-xs">
                      <Link
                        href="/profile"
                        onClick={() => setUserMenuOpen(false)}
                        className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-brand-700"
                        role="menuitem"
                      >
                        <IconUser size={15} className="text-slate-500" />
                        Hồ sơ & Trọng số AI
                        {!user.isEmailVerified && (
                          <span className="ml-auto rounded-full bg-amber-500 w-2 h-2" title="Chưa xác thực email" />
                        )}
                      </Link>
                      <Link
                        href="/my-trips"
                        onClick={() => setUserMenuOpen(false)}
                        className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-brand-700"
                        role="menuitem"
                      >
                        <IconRoute size={15} className="text-slate-500" />
                        Chuyến đi của tôi
                      </Link>
                      <Link
                        href="/community"
                        onClick={() => setUserMenuOpen(false)}
                        className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-brand-700"
                        role="menuitem"
                      >
                        <IconBook size={15} className="text-slate-500" />
                        Bài viết cộng đồng
                      </Link>
                      <Link
                        href="/discover"
                        onClick={() => setUserMenuOpen(false)}
                        className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-brand-700"
                        role="menuitem"
                      >
                        <IconGlobe size={15} className="text-slate-500" />
                        Khám phá địa điểm
                      </Link>

                      {isAdmin && (
                        <Link
                          href="/admin"
                          onClick={() => setUserMenuOpen(false)}
                          className="flex items-center gap-2.5 rounded-lg bg-amber-50/60 px-2.5 py-2 font-medium text-amber-900 transition-colors hover:bg-amber-100/80"
                          role="menuitem"
                        >
                          <IconShield size={15} className="text-amber-600" />
                          Trang quản trị (Admin)
                        </Link>
                      )}
                    </div>

                    {/* Logout Button */}
                    <div className="mt-2 border-t border-slate-100 pt-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setUserMenuOpen(false);
                          logout();
                        }}
                        className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-semibold text-rose-600 transition-colors hover:bg-rose-50"
                        role="menuitem"
                      >
                        <IconLogOut size={15} />
                        Đăng xuất
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Link
                  href="/login"
                  className="rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50"
                >
                  Đăng nhập
                </Link>
                <Link
                  href="/"
                  className="inline-flex items-center gap-1.5 rounded-full bg-brand-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-brand-700"
                >
                  <IconSparkles size={13} />
                  Bắt đầu
                </Link>
              </div>
            ))}
        </div>
      </div>

      {/* 4. Điều hướng di động (Mobile Toolbar Sub-Navigation) */}
      <nav
        className="scrollbar-slim flex items-center gap-1 overflow-x-auto border-t border-slate-100 bg-white/95 px-3 py-1.5 md:hidden"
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
              className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                isActive
                  ? "bg-brand-50 text-brand-700 font-semibold ring-1 ring-brand-200/60"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              <Icon
                size={14}
                className={isActive ? "text-brand-600" : "text-slate-500"}
              />
              {item.short ?? item.label}
            </Link>
          );
        })}

        {isAdmin && (
          <Link
            href="/admin"
            className="flex shrink-0 items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 transition-colors hover:bg-amber-100"
          >
            <IconShield size={14} className="text-amber-600" />
            Admin
          </Link>
        )}
      </nav>
    </header>
  );
}
