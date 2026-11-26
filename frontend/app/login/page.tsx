"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import SiteHeader from "../../components/SiteHeader";
import { useAuth } from "../../lib/auth";
import {
  IconLogo,
  IconShield,
  IconRoute,
  IconWallet,
  IconCheck,
  IconUser,
  IconSparkles,
} from "../../components/Icons";

const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api";

export default function AuthPage() {
  const router = useRouter();
  const { login, register } = useAuth();
  const [isLogin, setIsLogin] = useState(true);
  const [loading, setLoading] = useState(false);
  const [emailInput, setEmailInput] = useState("");
  const [passwordInput, setPasswordInput] = useState("");
  const [nameInput, setNameInput] = useState("");
  const [notice, setNotice] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // ── Trạng thái Quên mật khẩu ──
  const [showForgot, setShowForgot] = useState(false);
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotNotice, setForgotNotice] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  async function handleForgotPassword(e: React.FormEvent) {
    e.preventDefault();
    setForgotLoading(true);
    setForgotNotice(null);
    try {
      const res = await fetch(`${API_BASE}/auth/forgot-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: forgotEmail }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? `Lỗi ${res.status}`);
      setForgotNotice({ type: "success", text: data.message });
    } catch (err: any) {
      setForgotNotice({
        type: "error",
        text: err.message ?? "Không thể gửi yêu cầu, vui lòng thử lại.",
      });
    } finally {
      setForgotLoading(false);
    }
  }

  async function performLogin(email: string, pass: string) {
    setLoading(true);
    setNotice(null);
    try {
      await login(email, pass);
      setNotice({ type: "success", text: "Đăng nhập thành công!" });
      const next = new URLSearchParams(window.location.search).get("next");
      router.push(next && next.startsWith("/") && !next.startsWith("//") ? next : "/my-trips");
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Đăng nhập thất bại, vui lòng kiểm tra lại.",
      });
      setLoading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (isLogin) {
      await performLogin(emailInput, passwordInput);
    } else {
      setLoading(true);
      setNotice(null);
      try {
        await register({ email: emailInput, password: passwordInput, name: nameInput || undefined });
        setNotice({
          type: "success",
          text: "Tạo tài khoản thành công! Vào Hồ sơ cá nhân để xác thực email khi bạn muốn đăng bài cộng đồng, đánh giá địa điểm hoặc bình luận.",
        });
        const next = new URLSearchParams(window.location.search).get("next");
        setTimeout(() => {
          router.push(next && next.startsWith("/") && !next.startsWith("//") ? next : "/my-trips");
        }, 1200);
      } catch (err) {
        setNotice({
          type: "error",
          text: err instanceof Error ? err.message : "Không kết nối được máy chủ — hãy thử lại.",
        });
        setLoading(false);
      }
    }
  }

  function handleQuickLogin(role: "ADMIN" | "USER") {
    if (role === "ADMIN") {
      setEmailInput("admin@travel.ai");
      setPasswordInput("Admin@12345");
      performLogin("admin@travel.ai", "Admin@12345");
    } else {
      setEmailInput("demo@travel.ai");
      setPasswordInput("Demo@12345");
      performLogin("demo@travel.ai", "Demo@12345");
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <SiteHeader />

      <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-10 sm:px-6 lg:grid-cols-2 lg:py-16 flex-1">
        {/* ---------- Cột trái: Giới thiệu tính năng đồ án ---------- */}
        <section className="hidden lg:block">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-500 transition-colors hover:text-brand-600"
          >
            ← Về trang chủ
          </Link>

          <span className="mt-8 inline-flex items-center gap-2 rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700">
            <IconLogo size={13} />
            Travel AI Planner
          </span>

          <h1 className="mt-5 text-3xl font-extrabold leading-tight tracking-tight text-slate-900">
            Lưu trữ hành trình,
            <br />
            đồng bộ và tinh chỉnh mọi lúc
          </h1>

          <p className="mt-4 max-w-md text-[15px] leading-relaxed text-slate-600">
            Đăng nhập để quản lý danh sách chuyến đi, bảo toàn kết quả tạo lịch trình và
            tiếp tục tinh chỉnh qua hội thoại AI tự nhiên.
          </p>

          <ul className="mt-8 space-y-4">
            {[
              {
                Icon: IconRoute,
                title: "Lưu & đồng bộ hành trình",
                desc: "Mọi thay đổi trên giao diện và chat AI được ghi nhận tức thì vào cơ sở dữ liệu.",
              },
              {
                Icon: IconWallet,
                title: "Kiểm soát chi phí & ngân sách",
                desc: "Tự động phân bổ ngân sách theo ngày và cân đối chi phí phòng ở, ăn uống, tham quan.",
              },
              {
                Icon: IconShield,
                title: "Kiểm định ràng buộc 4 trạng thái",
                desc: "Đảm bảo lịch trình đáp ứng đầy đủ yêu cầu: thỏa mãn, xung đột địa lý hoặc cần bổ sung.",
              },
            ].map(({ Icon, title, desc }) => (
              <li key={title} className="flex gap-3">
                <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-brand-600 ring-1 ring-slate-200/80 shadow-2xs">
                  <Icon size={17} />
                </span>
                <div>
                  <p className="text-sm font-bold text-slate-900">{title}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                    {desc}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        {/* ---------- Cột phải: Form xác thực ---------- */}
        <section className="card mx-auto w-full max-w-md overflow-hidden border-slate-200 shadow-lift">
          <div className="px-6 pt-7 pb-4 text-center sm:px-8">
            <h2 className="flex items-center justify-center gap-2 text-xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
              <span className="text-brand-600">
                <IconLogo size={22} />
              </span>
              {isLogin ? "Đăng nhập tài khoản" : "Tạo tài khoản mới"}
            </h2>
            <p className="mt-1.5 text-xs text-slate-600 [text-wrap:pretty]">
              {isLogin
                ? "Đăng nhập để truy cập chuyến đi và lưu lịch trình"
                : "Khởi tạo tài khoản để bắt đầu trải nghiệm đầy đủ"}
            </p>
          </div>

          {/* Tabs Đăng nhập / Đăng ký */}
          <div
            role="tablist"
            aria-label="Chế độ xác thực"
            className="flex border-b border-slate-200 bg-slate-50/50"
          >
            {(
              [
                ["Đăng nhập", true],
                ["Đăng ký", false],
              ] as Array<[string, boolean]>
            ).map(([label, value]) => (
              <button
                key={label}
                role="tab"
                aria-selected={isLogin === value}
                onClick={() => {
                  setIsLogin(value);
                  setNotice(null);
                }}
                className={`flex-1 py-3 text-xs sm:text-sm font-bold transition-colors ${
                  isLogin === value
                    ? "border-b-2 border-brand-600 text-brand-600 bg-white"
                    : "text-slate-500 hover:text-slate-700"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="p-6 sm:p-8">
            {/* ── Form Quên mật khẩu ── */}
            {showForgot ? (
              <form onSubmit={handleForgotPassword} className="space-y-4">
                <div>
                  <label
                    htmlFor="forgot-email"
                    className="mb-1 block text-xs font-semibold text-slate-700"
                  >
                    Email tài khoản
                  </label>
                  <input
                    id="forgot-email"
                    type="email"
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    required
                    placeholder="name@example.com"
                    autoComplete="email"
                    className="field !text-xs sm:!text-sm"
                  />
                </div>

                {forgotNotice && (
                  <p
                    role="status"
                    className={`flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs leading-relaxed ${
                      forgotNotice.type === "error"
                        ? "border-red-200 bg-red-50 text-red-700"
                        : "border-emerald-200 bg-emerald-50 text-emerald-700"
                    }`}
                  >
                    <span className="mt-0.5 shrink-0">
                      <IconCheck size={14} />
                    </span>
                    {forgotNotice.text}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={forgotLoading}
                  className="btn btn-primary w-full !py-2.5 text-xs sm:text-sm font-bold mt-2"
                >
                  {forgotLoading ? (
                    <>
                      <Spinner />
                      Đang gửi…
                    </>
                  ) : (
                    "Gửi hướng dẫn đặt lại mật khẩu"
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowForgot(false);
                    setForgotNotice(null);
                    setForgotEmail("");
                  }}
                  className="w-full text-center text-xs text-slate-500 hover:text-slate-700 transition-colors mt-1"
                >
                  ← Quay lại đăng nhập
                </button>
              </form>
            ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {!isLogin && (
                <div>
                  <label
                    htmlFor="name"
                    className="mb-1 block text-xs font-semibold text-slate-700"
                  >
                    Họ và tên
                  </label>
                  <input
                    id="name"
                    name="name"
                    type="text"
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    required={!isLogin}
                    placeholder="Nguyễn Văn A"
                    className="field !text-xs sm:!text-sm"
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="email"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Email
                </label>
                <input
                  id="email"
                  name="email"
                  type="email"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  required
                  placeholder="name@example.com"
                  autoComplete="email"
                  className="field !text-xs sm:!text-sm"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label
                    htmlFor="password"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Mật khẩu
                  </label>
                  {isLogin && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowForgot(true);
                        setForgotEmail(emailInput);
                        setForgotNotice(null);
                      }}
                      className="text-[11px] text-brand-600 hover:text-brand-700 hover:underline font-medium transition-colors"
                    >
                      Quên mật khẩu?
                    </button>
                  )}
                </div>
                <input
                  id="password"
                  name="password"
                  type="password"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  required
                  placeholder="••••••••"
                  autoComplete={isLogin ? "current-password" : "new-password"}
                  className="field !text-xs sm:!text-sm"
                />
              </div>

              {!isLogin && (
                <div className="rounded-xl border border-sky-200 bg-sky-50/70 px-3 py-2.5 text-[11px] leading-relaxed text-sky-900">
                  <strong>Lưu ý xác thực email:</strong> Sau khi tạo tài khoản, bạn có thể vào mục{" "}
                  <strong>Hồ sơ cá nhân</strong> để gửi mã xác thực email nhằm mở khóa quyền{" "}
                  <strong>đăng bài cộng đồng, đánh giá địa điểm và bình luận</strong>.
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="btn btn-primary w-full !py-2.5 text-xs sm:text-sm font-bold mt-2"
              >
                {loading ? (
                  <>
                    <Spinner />
                    Đang xử lý…
                  </>
                ) : isLogin ? (
                  "Đăng nhập"
                ) : (
                  "Tạo tài khoản"
                )}
              </button>
            </form>
            )}

            {/* Thông báo lỗi / thành công */}
            {notice && (
              <p
                role="status"
                className={`mt-4 flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs leading-relaxed ${
                  notice.type === "error"
                    ? "border-red-200 bg-red-50 text-red-700"
                    : "border-emerald-200 bg-emerald-50 text-emerald-700"
                }`}
              >
                <span className="mt-0.5 shrink-0">
                  <IconCheck size={14} />
                </span>
                {notice.text}
              </p>
            )}

            {/* Phục vụ kiểm thử đồ án: Đăng nhập 1 chạm */}
            <div className="mt-6 border-t border-slate-100 pt-5">
              <p className="text-center text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-3">
                Thử nghiệm nhanh đồ án (Một chạm)
              </p>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleQuickLogin("ADMIN")}
                  disabled={loading}
                  className="flex flex-col items-center justify-center gap-1 rounded-xl border border-amber-200 bg-amber-50/70 p-2.5 text-center transition-colors hover:bg-amber-100/70"
                  title="Đăng nhập tài khoản Quản trị viên hệ thống"
                >
                  <span className="flex items-center gap-1 text-[11px] font-bold text-amber-900">
                    <IconShield size={12} /> Admin
                  </span>
                  <span className="text-[11px] font-medium text-amber-900 truncate max-w-full">
                    admin@travel.ai
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleQuickLogin("USER")}
                  disabled={loading}
                  className="flex flex-col items-center justify-center gap-1 rounded-xl border border-brand-200 bg-brand-50/70 p-2.5 text-center transition-colors hover:bg-brand-100/70"
                  title="Đăng nhập tài khoản Người dùng tiêu chuẩn"
                >
                  <span className="flex items-center gap-1 text-[11px] font-bold text-brand-800">
                    <IconUser size={12} /> Du khách
                  </span>
                  <span className="text-[11px] font-medium text-brand-700 truncate max-w-full">
                    demo@travel.ai
                  </span>
                </button>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

function Spinner() {
  return (
    <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
      <circle
        className="opacity-25"
        cx="12"
        cy="12"
        r="10"
        stroke="currentColor"
        strokeWidth="4"
      />
      <path
        className="opacity-75"
        fill="currentColor"
        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
      />
    </svg>
  );
}
