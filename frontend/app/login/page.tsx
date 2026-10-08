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
} from "../../components/Icons";

/**
 * Trang đăng nhập / đăng ký — gọi POST /api/auth/login và /api/auth/register.
 * Sau khi có token: điều hướng tới `?next=` (nếu an toàn) hoặc /my-trips.
 */
export default function AuthPage() {
  const router = useRouter();
  const { login, register } = useAuth();
  const [isLogin, setIsLogin] = useState(true);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setNotice(null);

    const form = new FormData(e.currentTarget);
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");
    const name = String(form.get("name") ?? "").trim();

    try {
      if (isLogin) {
        await login(email, password);
      } else {
        await register({ email, password, name: name || undefined });
      }
      setNotice({ type: "success", text: isLogin ? "Đăng nhập thành công!" : "Tạo tài khoản thành công!" });
      // Về trang gọi tới (?next=) nếu là đường dẫn nội bộ, không thì về my-trips
      const next = new URLSearchParams(window.location.search).get("next");
      router.push(next && next.startsWith("/") && !next.startsWith("//") ? next : "/my-trips");
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Không kết nối được máy chủ — hãy thử lại.",
      });
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <SiteHeader />

      <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-10 sm:px-6 lg:grid-cols-2 lg:py-16">
        {/* ---------- Cột trái: giá trị sản phẩm ---------- */}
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

          <h1 className="mt-5 text-3xl font-bold leading-tight tracking-tight text-slate-900">
            Lưu lại mọi hành trình,
            <br />
            chỉnh sửa bất cứ lúc nào
          </h1>

          <p className="mt-4 max-w-md text-[15px] leading-relaxed text-slate-600">
            Tạo tài khoản để lưu lịch trình, theo dõi ngân sách và tiếp tục chỉnh
            sửa bằng ngôn ngữ tự nhiên ở lần kế tiếp.
          </p>

          <ul className="mt-8 space-y-4">
            {[
              {
                Icon: IconRoute,
                title: "Lưu & đồng bộ hành trình",
                desc: "Mọi thay đổi trên giao diện được ghi thẳng vào lịch trình.",
              },
              {
                Icon: IconWallet,
                title: "Theo dõi ngân sách",
                desc: "Tự động cắt hoạt động có giá trị/chi phí thấp nhất khi vượt hạn mức.",
              },
              {
                Icon: IconShield,
                title: "Kết quả có thể kiểm chứng",
                desc: "Mỗi bước của pipeline đều có số liệu đo lường riêng.",
              },
            ].map(({ Icon, title, desc }) => (
              <li key={title} className="flex gap-3">
                <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-brand-600 ring-1 ring-slate-200">
                  <Icon size={17} />
                </span>
                <div>
                  <p className="text-sm font-semibold text-slate-900">{title}</p>
                  <p className="mt-0.5 text-[13px] leading-relaxed text-slate-600">
                    {desc}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        {/* ---------- Cột phải: form ---------- */}
        <section className="card mx-auto w-full max-w-md overflow-hidden">
          <div className="px-6 pt-7 pb-5 text-center sm:px-8">
            <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-brand-600 text-white">
              <IconLogo size={21} />
            </span>
            <h2 className="mt-4 text-xl font-bold tracking-tight text-slate-900">
              {isLogin ? "Chào mừng bạn quay trở lại" : "Tạo tài khoản mới"}
            </h2>
            <p className="mt-1.5 text-sm text-slate-500">
              {isLogin
                ? "Đăng nhập để tiếp tục hành trình của bạn"
                : "Lưu và quản lý các chuyến đi của bạn"}
            </p>
          </div>

          {/* Tabs */}
          <div
            role="tablist"
            aria-label="Chế độ xác thực"
            className="flex border-b border-slate-200"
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
                className={`flex-1 py-3 text-sm font-semibold transition-colors ${
                  isLogin === value
                    ? "border-b-2 border-brand-600 text-brand-600"
                    : "text-slate-500 hover:text-slate-700"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="p-6 sm:p-8">
            <form onSubmit={handleSubmit} className="space-y-4">
              {!isLogin && (
                <div>
                  <label
                    htmlFor="name"
                    className="mb-1.5 block text-sm font-medium text-slate-700"
                  >
                    Họ và tên
                  </label>
                  <input
                    id="name"
                    name="name"
                    type="text"
                    required={!isLogin}
                    placeholder="Nguyễn Văn A"
                    className="field"
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="email"
                  className="mb-1.5 block text-sm font-medium text-slate-700"
                >
                  Email
                </label>                  <input
                    id="email"
                    name="email"
                    type="email"
                  required
                  placeholder="name@example.com"
                  autoComplete="email"
                  className="field"
                />
              </div>

              <div>
                <label
                  htmlFor="password"
                  className="mb-1.5 block text-sm font-medium text-slate-700"
                >
                  Mật khẩu
                </label>                  <input
                    id="password"
                    name="password"
                    type="password"
                  required
                  placeholder="••••••••"
                  autoComplete={isLogin ? "current-password" : "new-password"}
                  className="field"
                />
              </div>

              {isLogin && (
                <div className="flex justify-end">
                  <a
                    href="#"
                    className="text-sm font-medium text-brand-600 hover:text-brand-700"
                  >
                    Quên mật khẩu?
                  </a>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="btn btn-primary w-full !py-3"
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

            {/* Thông báo lỗi / thành công */}
            {notice && (
              <p
                role="status"
                className={`mt-4 flex items-start gap-2 rounded-lg border px-3 py-2.5 text-[13px] leading-relaxed ${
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

            {/* Social */}
            <div className="relative mt-7">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-slate-200" />
              </div>
              <div className="relative flex justify-center">
                <span className="bg-white px-3 text-xs text-slate-400">
                  Hoặc tiếp tục với
                </span>
              </div>
            </div>

            <button
              type="button"
              className="btn btn-secondary mt-5 w-full !py-2.5"
            >
              <svg className="h-[18px] w-[18px]" viewBox="0 0 24 24">
                <path
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  fill="#4285F4"
                />
                <path
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  fill="#34A853"
                />
                <path
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  fill="#FBBC05"
                />
                <path
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  fill="#EA4335"
                />
              </svg>
              Tiếp tục với Google
            </button>

            <p className="mt-5 text-center text-xs text-slate-400">
              Bằng việc tiếp tục, bạn đồng ý với điều khoản sử dụng.
            </p>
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
