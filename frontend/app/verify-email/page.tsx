"use client";

import { useEffect, useState, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import SiteHeader from "../../components/SiteHeader";
import { apiFetch, useAuth, AuthUser } from "../../lib/auth";
import { IconCheck, IconAlert, IconShield, IconSparkles } from "../../components/Icons";

function VerifyEmailContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token");
  const emailParam = searchParams.get("email");

  const { user, setSession } = useAuth();
  const [loading, setLoading] = useState(Boolean(token));
  const [success, setSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Form nhập mã OTP thủ công
  const [otp, setOtp] = useState("");
  const [emailInput, setEmailInput] = useState(emailParam || user?.email || "");
  const [submittingOtp, setSubmittingOtp] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendNotice, setResendNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;

    let active = true;
    setLoading(true);
    setErrorMessage(null);

    apiFetch<{ message: string; data?: { token: string; user: AuthUser } }>("/auth/verify-email", {
      method: "POST",
      json: { token },
    })
      .then((res) => {
        if (!active) return;
        setSuccess(true);
        if (res.data?.token && res.data?.user) {
          setSession(res.data.token, res.data.user);
        }
      })
      .catch((err) => {
        if (!active) return;
        setErrorMessage(
          err instanceof Error
            ? err.message
            : "Liên kết xác thực không hợp lệ hoặc đã hết hạn."
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [token, setSession]);

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    if (!otp.trim() || otp.trim().length !== 6) {
      setErrorMessage("Vui lòng nhập đúng 6 chữ số mã xác nhận.");
      return;
    }

    setSubmittingOtp(true);
    setErrorMessage(null);

    try {
      const res = await apiFetch<{ message: string; data?: { token: string; user: AuthUser } }>(
        "/auth/verify-email",
        {
          method: "POST",
          json: {
            otp: otp.trim(),
            email: emailInput.trim() || undefined,
          },
        }
      );
      setSuccess(true);
      if (res.data?.token && res.data?.user) {
        setSession(res.data.token, res.data.user);
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Mã xác thực không hợp lệ hoặc đã hết hạn."
      );
    } finally {
      setSubmittingOtp(false);
    }
  }

  async function handleResend() {
    setResending(true);
    setResendNotice(null);
    setErrorMessage(null);
    try {
      const res = await apiFetch<{ message: string; devLink?: string }>("/auth/send-verify-otp", {
        method: "POST",
      });
      setResendNotice(res.message || "Đã gửi lại email xác thực. Vui lòng kiểm tra hộp thư!");
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Không thể gửi lại email xác thực. Vui lòng đăng nhập trước."
      );
    } finally {
      setResending(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <SiteHeader />

      <main className="mx-auto max-w-xl px-4 py-16 sm:px-6 flex-1 w-full flex items-center justify-center">
        <div className="card w-full p-8 sm:p-10 shadow-md border border-slate-200 bg-white text-center">
          {/* Header icon */}
          <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 ring-8 ring-brand-50/50">
            {loading ? (
              <span className="h-7 w-7 animate-spin rounded-full border-3 border-brand-600 border-t-transparent" />
            ) : success ? (
              <span className="text-3xl">🎉</span>
            ) : (
              <IconShield size={32} />
            )}
          </div>

          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {loading
              ? "Đang xác thực tài khoản…"
              : success
              ? "Xác thực Email Thành Công!"
              : "Xác thực tài khoản Email"}
          </h1>

          <p className="mt-2 text-sm text-slate-600 leading-relaxed">
            {loading
              ? "Hệ thống đang kiểm tra liên kết xác thực của bạn. Vui lòng chờ giây lát…"
              : success
              ? "Tuyệt vời! Địa chỉ email của bạn đã được chứng thực thành công. Bạn hiện có toàn quyền đăng bài cộng đồng, đánh giá và chia sẻ trải nghiệm du lịch."
              : "Nhập mã 6 chữ số được gửi đến hộp thư của bạn hoặc kiểm tra lại liên kết xác thực."}
          </p>

          {/* Trạng thái thành công */}
          {success && (
            <div className="mt-8 space-y-4">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-4 text-emerald-800 text-sm font-medium flex items-center justify-center gap-2">
                <IconCheck size={18} className="text-emerald-600" />
                Tài khoản đã sẵn sàng hoạt động với đầy đủ quyền năng
              </div>

              <div className="flex flex-col sm:flex-row gap-3 pt-2 justify-center">
                <Link href="/" className="btn btn-primary !py-2.5">
                  <IconSparkles size={16} />
                  Lập lịch trình ngay
                </Link>
                <Link href="/community" className="btn btn-secondary !py-2.5">
                  Vào cộng đồng
                </Link>
                <Link href="/profile" className="btn btn-secondary !py-2.5">
                  Hồ sơ cá nhân
                </Link>
              </div>
            </div>
          )}

          {/* Lỗi xác thực */}
          {!loading && !success && errorMessage && (
            <div className="mt-6 rounded-xl border border-rose-200 bg-rose-50 p-4 text-left text-sm text-rose-700 flex items-start gap-2.5">
              <IconAlert size={18} className="shrink-0 mt-0.5 text-rose-500" />
              <div>
                <p className="font-semibold">Xác thực chưa thành công</p>
                <p className="mt-0.5 text-xs text-rose-600">{errorMessage}</p>
              </div>
            </div>
          )}

          {/* Thông báo gửi lại */}
          {!loading && !success && resendNotice && (
            <div className="mt-6 rounded-xl border border-sky-200 bg-sky-50 p-4 text-left text-sm text-sky-800 flex items-start gap-2.5">
              <IconCheck size={18} className="shrink-0 mt-0.5 text-sky-600" />
              <div>{resendNotice}</div>
            </div>
          )}

          {/* Form nhập OTP thủ công nếu chưa thành công */}
          {!loading && !success && (
            <form onSubmit={handleVerifyOtp} className="mt-8 text-left space-y-4">
              {!user && (
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                    Địa chỉ Email của bạn
                  </label>
                  <input
                    type="email"
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    required
                    placeholder="name@example.com"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-800 focus:border-brand-500 focus:outline-hidden"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                  Mã OTP 6 chữ số
                </label>
                <input
                  type="text"
                  maxLength={6}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                  placeholder="Ví dụ: 123456"
                  className="w-full text-center tracking-[0.4em] font-mono text-xl font-bold rounded-xl border border-slate-200 px-3.5 py-2.5 text-slate-800 focus:border-brand-500 focus:outline-hidden"
                />
              </div>

              <button
                type="submit"
                disabled={submittingOtp || otp.length !== 6}
                className="btn btn-primary w-full !py-2.5 justify-center shadow-xs"
              >
                {submittingOtp ? "Đang kiểm tra…" : "Xác nhận mã OTP"}
              </button>

              <div className="pt-2 text-center">
                <button
                  type="button"
                  onClick={handleResend}
                  disabled={resending}
                  className="text-xs font-medium text-brand-600 hover:text-brand-700 hover:underline"
                >
                  {resending ? "Đang gửi lại email…" : "Chưa nhận được email? Gửi lại mã"}
                </button>
              </div>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm text-slate-500">
          Đang tải…
        </div>
      }
    >
      <VerifyEmailContent />
    </Suspense>
  );
}
