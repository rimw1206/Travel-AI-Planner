"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import SiteHeader from "../../components/SiteHeader";
import {
  IconUser,
  IconShield,
  IconCheck,
  IconAlert,
  IconRoute,
  IconBook,
  IconStarFilled,
  IconWallet,
  IconFood,
  IconSparkles,
  IconTag,
  IconClock,
} from "../../components/Icons";
import { apiFetch, useAuth } from "../../lib/auth";

interface UserProfileData {
  id: string;
  email: string;
  name: string | null;
  role: "USER" | "ADMIN";
  isEmailVerified: boolean;
  preferences: {
    weights: {
      cost: number;
      food: number;
      shopping: number;
      entertainment: number;
    };
    pace?: "slow" | "moderate" | "fast";
    defaultInterests?: string[];
  };
  createdAt: string;
  stats: {
    tripsCount: number;
    postsCount: number;
    reviewsCount: number;
  };
}

const INTEREST_OPTIONS = [
  "Cà phê & chill",
  "Ẩm thực",
  "Thiên nhiên",
  "Check-in",
  "Văn hóa & Di sản",
  "Mua sắm",
  "Nghỉ dưỡng",
  "Biển đảo",
];

const PRESET_WEIGHTS = {
  budget: {
    name: "Tiết kiệm",
    weights: { cost: 0.6, food: 0.2, shopping: 0.1, entertainment: 0.1 },
  },
  foodie: {
    name: "Ẩm thực",
    weights: { cost: 0.1, food: 0.6, shopping: 0.1, entertainment: 0.2 },
  },
  explorer: {
    name: "Khám phá",
    weights: { cost: 0.15, food: 0.15, shopping: 0.1, entertainment: 0.6 },
  },
  balanced: {
    name: "Cân bằng",
    weights: { cost: 0.25, food: 0.25, shopping: 0.25, entertainment: 0.25 },
  },
};

export default function ProfilePage() {
  const router = useRouter();
  const { user, loading: authLoading, refreshUser } = useAuth();

  const [profile, setProfile] = useState<UserProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Form cập nhật họ tên
  const [name, setName] = useState("");
  const [updatingName, setUpdatingName] = useState(false);
  const [nameNotice, setNameNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Form xác thực email OTP
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [otpNotice, setOtpNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Form trọng số AI & sở thích
  const [weights, setWeights] = useState({
    cost: 0.25,
    food: 0.25,
    shopping: 0.25,
    entertainment: 0.25,
  });
  const [pace, setPace] = useState<"slow" | "moderate" | "fast">("moderate");
  const [selectedInterests, setSelectedInterests] = useState<string[]>([]);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [prefsNotice, setPrefsNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Form đổi mật khẩu
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [changingPw, setChangingPw] = useState(false);
  const [pwNotice, setPwNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Tải dữ liệu hồ sơ
  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.push("/login?next=/profile");
      return;
    }

    setLoading(true);
    apiFetch<{ data: UserProfileData }>("/user/profile")
      .then((res) => {
        const d = res.data;
        setProfile(d);
        setName(d.name || "");
        if (d.preferences?.weights) {
          setWeights(d.preferences.weights);
        }
        if (d.preferences?.pace) {
          setPace(d.preferences.pace);
        }
        if (d.preferences?.defaultInterests) {
          setSelectedInterests(d.preferences.defaultInterests);
        }
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : "Không tải được thông tin cá nhân");
      })
      .finally(() => {
        setLoading(false);
      });
  }, [user, authLoading, router]);

  // Cập nhật tên
  async function handleUpdateName(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setUpdatingName(true);
    setNameNotice(null);
    try {
      await apiFetch("/user/profile", {
        method: "PUT",
        json: { name: name.trim() },
      });
      await refreshUser();
      setNameNotice({ type: "success", text: "Đã cập nhật họ tên thành công!" });
    } catch (err) {
      setNameNotice({ type: "error", text: err instanceof Error ? err.message : "Cập nhật thất bại" });
    } finally {
      setUpdatingName(false);
    }
  }

  // Đổi mật khẩu
  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwNotice(null);
    if (newPassword.length < 8) {
      setPwNotice({ type: "error", text: "Mật khẩu mới cần ít nhất 8 ký tự." });
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPwNotice({ type: "error", text: "Mật khẩu xác nhận không khớp." });
      return;
    }
    setChangingPw(true);
    try {
      const res = await apiFetch<{ message: string }>("/auth/change-password", {
        method: "POST",
        json: { currentPassword, newPassword },
      });
      setPwNotice({ type: "success", text: res.message || "Đổi mật khẩu thành công!" });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmNewPassword("");
    } catch (err) {
      setPwNotice({ type: "error", text: err instanceof Error ? err.message : "Đổi mật khẩu thất bại" });
    } finally {
      setChangingPw(false);
    }
  }

  // Gửi mã OTP xác thực
  async function handleSendOtp() {
    setSendingOtp(true);
    setOtpNotice(null);
    try {
      const res = await apiFetch<{ message: string }>("/auth/send-verify-otp", {
        method: "POST",
      });
      setOtpSent(true);
      setOtpNotice({
        type: "success",
        text: res.message || "Mã xác thực 6 số đã được gửi tới email của bạn!",
      });
    } catch (err) {
      setOtpNotice({ type: "error", text: err instanceof Error ? err.message : "Gửi mã xác thực thất bại" });
    } finally {
      setSendingOtp(false);
    }
  }

  // Xác thực mã OTP
  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    if (!otp.trim()) return;
    setVerifyingOtp(true);
    setOtpNotice(null);
    try {
      await apiFetch("/auth/verify-email", {
        method: "POST",
        json: { otp: otp.trim() },
      });
      await refreshUser();
      setProfile((prev) => (prev ? { ...prev, isEmailVerified: true } : prev));
      setOtpNotice({
        type: "success",
        text: "🎉 Chúc mừng! Email đã được xác thực thành công. Bạn đã có quyền bình luận và gửi đánh giá.",
      });
      setOtpSent(false);
    } catch (err) {
      setOtpNotice({ type: "error", text: err instanceof Error ? err.message : "Xác thực thất bại" });
    } finally {
      setVerifyingOtp(false);
    }
  }

  // Áp dụng bộ trọng số mẫu (Presets)
  function applyPreset(key: keyof typeof PRESET_WEIGHTS) {
    setWeights(PRESET_WEIGHTS[key].weights);
  }

  // Toggle sở thích
  function toggleInterest(tag: string) {
    setSelectedInterests((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  }

  // Lưu cấu hình trọng số & sở thích
  async function handleSavePreferences(e: React.FormEvent) {
    e.preventDefault();
    setSavingPrefs(true);
    setPrefsNotice(null);
    try {
      await apiFetch("/user/preferences", {
        method: "PUT",
        json: {
          weights,
          pace,
          defaultInterests: selectedInterests,
        },
      });
      await refreshUser();
      setPrefsNotice({
        type: "success",
        text: "Đã lưu cài đặt trọng số AI thành công! AI Planner sẽ ưu tiên áp dụng cấu hình này khi bạn lập lịch trình.",
      });
    } catch (err) {
      setPrefsNotice({ type: "error", text: err instanceof Error ? err.message : "Lưu cài đặt thất bại" });
    } finally {
      setSavingPrefs(false);
    }
  }

  if (authLoading || loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col">
        <SiteHeader active="/profile" />
        <main className="flex-1 flex items-center justify-center p-8">
          <div className="flex items-center gap-3 text-slate-500 text-sm">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-brand-600 border-t-transparent" />
            Đang tải thông tin hồ sơ…
          </div>
        </main>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col">
        <SiteHeader active="/profile" />
        <main className="flex-1 max-w-4xl mx-auto w-full p-6">
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-center text-rose-700">
            {error || "Không tìm thấy thông tin tài khoản."}
          </div>
        </main>
      </div>
    );
  }

  const isVerified = profile.isEmailVerified;
  const userInitials = (profile.name || profile.email).slice(0, 2).toUpperCase();

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <SiteHeader active="/profile" />

      <main className="flex-1 max-w-4xl mx-auto w-full px-4 py-8 sm:px-6 space-y-8">
        {/* ============ Header Profile Card ============ */}
        <section className="card p-6 sm:p-8 bg-white shadow-sm border border-slate-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-brand-600 to-indigo-500 text-white flex items-center justify-center font-bold text-xl shadow-md shrink-0">
              {userInitials}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-bold text-slate-900">{profile.name || "Người dùng"}</h1>
                {profile.role === "ADMIN" ? (
                  <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800">
                    <IconShield size={12} /> Quản trị viên
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-md bg-brand-50 px-2 py-0.5 text-xs font-semibold text-brand-700">
                    <IconUser size={12} /> Thành viên
                  </span>
                )}
              </div>
              <p className="text-sm text-slate-500 mt-0.5">{profile.email}</p>
              <p className="text-xs text-slate-400 mt-1">
                Gia nhập từ:{" "}
                {new Intl.DateTimeFormat("vi-VN", { month: "long", year: "numeric" }).format(
                  new Date(profile.createdAt)
                )}
              </p>
            </div>
          </div>

          {/* Trạng thái xác thực email badge */}
          <div className="w-full sm:w-auto">
            {isVerified ? (
              <div className="inline-flex items-center gap-2 rounded-xl bg-emerald-50 px-3.5 py-2 border border-emerald-200 text-emerald-800 text-xs font-semibold shadow-2xs">
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500 text-white">
                  <IconCheck size={12} />
                </span>
                Email đã được xác thực an toàn
              </div>
            ) : (
              <div className="inline-flex items-center gap-2 rounded-xl bg-amber-50 px-3.5 py-2 border border-amber-200 text-amber-900 text-xs font-semibold shadow-2xs">
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-amber-500 text-white">
                  <IconAlert size={12} />
                </span>
                Email chưa được xác thực
              </div>
            )}
          </div>
        </section>

        {/* ============ Khối xác thực Email (nếu chưa verified) ============ */}
        {!isVerified && (
          <section className="card p-6 bg-gradient-to-r from-amber-50/80 to-orange-50/60 border border-amber-200/80 shadow-sm">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500 text-white shrink-0">
                <IconShield size={16} />
              </span>
              <div className="flex-1 min-w-0">
                <h2 className="text-base font-bold text-amber-950">Xác thực tài khoản Email</h2>
                <p className="mt-1 text-xs sm:text-sm text-amber-800 leading-relaxed">
                  Để đảm bảo cộng đồng du lịch văn minh và phòng chống spam,{" "}
                  <strong>chỉ tài khoản đã xác thực email mới có thể đăng bình luận bài viết và gửi đánh giá địa điểm</strong>.
                </p>

                {otpNotice && (
                  <p
                    className={`mt-3 rounded-lg border px-3 py-2 text-xs leading-relaxed font-medium ${
                      otpNotice.type === "error"
                        ? "border-rose-200 bg-rose-50 text-rose-700"
                        : "border-emerald-200 bg-emerald-50 text-emerald-800"
                    }`}
                  >
                    {otpNotice.text}
                  </p>
                )}

                {/* Form gửi và nhập OTP */}
                <div className="mt-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                  {!otpSent ? (
                    <button
                      type="button"
                      onClick={handleSendOtp}
                      disabled={sendingOtp}
                      className="btn btn-primary !py-2 !px-4 text-xs font-semibold"
                    >
                      {sendingOtp ? "Đang gửi mã…" : "Gửi mã xác thực (OTP)"}
                    </button>
                  ) : (
                    <form onSubmit={handleVerifyOtp} className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={otp}
                        onChange={(e) => setOtp(e.target.value)}
                        placeholder="Nhập mã 6 số…"
                        maxLength={6}
                        className="field !w-36 !h-9 text-center font-mono tracking-widest text-sm font-bold uppercase"
                      />
                      <button
                        type="submit"
                        disabled={verifyingOtp || otp.length !== 6}
                        className="btn btn-primary !py-2 !px-4 text-xs font-semibold"
                      >
                        {verifyingOtp ? "Đang xác thực…" : "Xác nhận OTP"}
                      </button>
                      <button
                        type="button"
                        onClick={handleSendOtp}
                        disabled={sendingOtp}
                        className="btn btn-secondary !py-2 !px-3 text-xs"
                      >
                        Gửi lại mã
                      </button>
                    </form>
                  )}
                </div>
              </div>
            </div>
          </section>
        )}

        {/* ============ Cấu hình Trọng số AI & Khẩu vị du lịch ============ */}
        <section className="card p-6 sm:p-8 bg-white shadow-sm border border-slate-200 space-y-6">
          <div className="border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
                <IconSparkles size={16} />
              </span>
              <h2 className="text-lg font-bold text-slate-900">
                Khẩu vị du lịch & Trọng số cá nhân hóa (Personal AI Weights)
              </h2>
            </div>
            <p className="mt-1 text-xs sm:text-sm text-slate-600 leading-relaxed">
              Tùy chỉnh mức độ ưu tiên theo phong cách riêng của bạn. Khi bạn yêu cầu lập lịch trình, AI Planner sẽ sử dụng
              bộ trọng số này thay vì cấu hình mặc định chung của hệ thống.
            </p>
          </div>

          {/* Quick Presets */}
          <div>
            <label className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Chọn nhanh theo phong cách (Presets):
            </label>
            <div className="mt-2 flex flex-wrap gap-2">
              {(Object.keys(PRESET_WEIGHTS) as Array<keyof typeof PRESET_WEIGHTS>).map((key) => {
                const p = PRESET_WEIGHTS[key];
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => applyPreset(key)}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700 transition-colors"
                  >
                    {p.name}
                  </button>
                );
              })}
            </div>
          </div>

          <form onSubmit={handleSavePreferences} className="space-y-6">
            {/* Sliders trọng số */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 bg-slate-50/70 p-5 rounded-xl border border-slate-200/80">
              {/* Cost */}
              <div className="space-y-2">
                <div className="flex justify-between items-center text-xs font-bold text-slate-700">
                  <span className="flex items-center gap-1.5">
                    <IconWallet size={14} className="text-emerald-600" />
                    Ưu tiên tiết kiệm chi phí
                  </span>
                  <span className="font-mono text-brand-600 bg-white px-2 py-0.5 rounded border border-slate-200">
                    {Math.round(weights.cost * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={weights.cost}
                  onChange={(e) => setWeights({ ...weights, cost: parseFloat(e.target.value) })}
                  className="w-full accent-brand-600 cursor-pointer"
                />
                <p className="text-[11px] text-slate-500">
                  Ưu tiên quán ăn bình dân, điểm tham quan miễn phí hoặc giá vé thấp.
                </p>
              </div>

              {/* Food */}
              <div className="space-y-2">
                <div className="flex justify-between items-center text-xs font-bold text-slate-700">
                  <span className="flex items-center gap-1.5">
                    <IconFood size={14} className="text-orange-600" />
                    Ưu tiên Ẩm thực & Quán ngon
                  </span>
                  <span className="font-mono text-brand-600 bg-white px-2 py-0.5 rounded border border-slate-200">
                    {Math.round(weights.food * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={weights.food}
                  onChange={(e) => setWeights({ ...weights, food: parseFloat(e.target.value) })}
                  className="w-full accent-brand-600 cursor-pointer"
                />
                <p className="text-[11px] text-slate-500">
                  Tập trung trải nghiệm đặc sản, quán ăn có tiếng và cafe chill.
                </p>
              </div>

              {/* Entertainment */}
              <div className="space-y-2">
                <div className="flex justify-between items-center text-xs font-bold text-slate-700">
                  <span className="flex items-center gap-1.5">
                    <IconSparkles size={14} className="text-indigo-600" />
                    Ưu tiên Vui chơi & Trải nghiệm
                  </span>
                  <span className="font-mono text-brand-600 bg-white px-2 py-0.5 rounded border border-slate-200">
                    {Math.round(weights.entertainment * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={weights.entertainment}
                  onChange={(e) =>
                    setWeights({ ...weights, entertainment: parseFloat(e.target.value) })
                  }
                  className="w-full accent-brand-600 cursor-pointer"
                />
                <p className="text-[11px] text-slate-500">
                  Ưu tiên danh lam thắng cảnh, hoạt động vui chơi giải trí ngoài trời.
                </p>
              </div>

              {/* Shopping */}
              <div className="space-y-2">
                <div className="flex justify-between items-center text-xs font-bold text-slate-700">
                  <span className="flex items-center gap-1.5">
                    <IconTag size={14} className="text-rose-600" />
                    Ưu tiên Mua sắm & Chợ đặc sản
                  </span>
                  <span className="font-mono text-brand-600 bg-white px-2 py-0.5 rounded border border-slate-200">
                    {Math.round(weights.shopping * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={weights.shopping}
                  onChange={(e) => setWeights({ ...weights, shopping: parseFloat(e.target.value) })}
                  className="w-full accent-brand-600 cursor-pointer"
                />
                <p className="text-[11px] text-slate-500">
                  Gợi ý chợ đêm, trung tâm thương mại và cửa hàng quà lưu niệm.
                </p>
              </div>
            </div>

            {/* Nhịp độ chuyến đi (Pace) */}
            <div className="space-y-2">
              <label className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                <IconClock size={14} className="text-slate-500" />
                Nhịp độ lịch trình mong muốn:
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[
                  { id: "slow", label: "Thong thả (Chill)", desc: "1 - 2 điểm/ngày, nhiều thời gian nghỉ ngơi" },
                  { id: "moderate", label: "Cân bằng (Tiêu chuẩn)", desc: "3 - 4 điểm/ngày, nhịp độ vừa phải" },
                  { id: "fast", label: "Dày đặc (Khám phá tối đa)", desc: "5+ điểm/ngày, check-in nhiều nhất có thể" },
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setPace(item.id as any)}
                    className={`p-3.5 rounded-xl border text-left transition-all ${
                      pace === item.id
                        ? "border-brand-500 bg-brand-50/60 ring-2 ring-brand-200 text-brand-900"
                        : "border-slate-200 bg-white hover:border-slate-300 text-slate-700"
                    }`}
                  >
                    <p className="text-xs font-bold">{item.label}</p>
                    <p className="text-[11px] text-slate-500 mt-1">{item.desc}</p>
                  </button>
                ))}
              </div>
            </div>

            {/* Sở thích mặc định */}
            <div className="space-y-2">
              <label className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Sở thích yêu thích thường trực:
              </label>
              <div className="flex flex-wrap gap-2">
                {INTEREST_OPTIONS.map((tag) => {
                  const active = selectedInterests.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => toggleInterest(tag)}
                      className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-all ${
                        active
                          ? "bg-brand-600 text-white shadow-2xs"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      }`}
                    >
                      {active ? `✓ ${tag}` : `+ ${tag}`}
                    </button>
                  );
                })}
              </div>
            </div>

            {prefsNotice && (
              <p
                className={`rounded-lg border px-3 py-2 text-xs leading-relaxed font-medium ${
                  prefsNotice.type === "error"
                    ? "border-rose-200 bg-rose-50 text-rose-700"
                    : "border-emerald-200 bg-emerald-50 text-emerald-800"
                }`}
              >
                {prefsNotice.text}
              </p>
            )}

            <button
              type="submit"
              disabled={savingPrefs}
              className="btn btn-primary !py-2.5 !px-6 text-xs font-bold shadow-sm"
            >
              {savingPrefs ? "Đang lưu cấu hình…" : "Lưu cấu hình AI cá nhân"}
            </button>
          </form>
        </section>

        {/* ============ Thông tin cơ bản & Thống kê ============ */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Form đổi tên */}
          <section className="card p-6 bg-white shadow-sm border border-slate-200 space-y-4">
            <h3 className="text-base font-bold text-slate-900">Thông tin cơ bản</h3>
            <form onSubmit={handleUpdateName} className="space-y-3">
              <div>
                <label className="text-xs font-medium text-slate-500 block mb-1">Họ và tên hiển thị</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={60}
                  className="field w-full text-sm"
                  placeholder="Nhập tên của bạn…"
                />
              </div>

              {nameNotice && (
                <p
                  className={`rounded-lg border px-3 py-2 text-xs leading-relaxed font-medium ${
                    nameNotice.type === "error"
                      ? "border-rose-200 bg-rose-50 text-rose-700"
                      : "border-emerald-200 bg-emerald-50 text-emerald-800"
                  }`}
                >
                  {nameNotice.text}
                </p>
              )}

              <button
                type="submit"
                disabled={updatingName || !name.trim()}
                className="btn btn-secondary !py-2 !px-4 text-xs font-semibold"
              >
                {updatingName ? "Đang lưu…" : "Cập nhật họ tên"}
              </button>
            </form>
          </section>

          {/* Đổi mật khẩu */}
          <section className="card p-6 bg-white shadow-sm border border-slate-200 space-y-4">
            <h3 className="text-base font-bold text-slate-900">Đổi mật khẩu</h3>
            <form onSubmit={handleChangePassword} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Mật khẩu hiện tại
                </label>
                <input
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  required
                  placeholder="Nhập mật khẩu hiện tại"
                  className="field !text-xs sm:!text-sm"
                  autoComplete="current-password"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Mật khẩu mới
                </label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                  placeholder="Ít nhất 8 ký tự"
                  className="field !text-xs sm:!text-sm"
                  autoComplete="new-password"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Xác nhận mật khẩu mới
                </label>
                <input
                  type="password"
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  required
                  placeholder="Nhập lại mật khẩu mới"
                  className="field !text-xs sm:!text-sm"
                  autoComplete="new-password"
                />
              </div>

              {pwNotice && (
                <p
                  role="status"
                  className={`flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs leading-relaxed ${
                    pwNotice.type === "error"
                      ? "border-red-200 bg-red-50 text-red-700"
                      : "border-emerald-200 bg-emerald-50 text-emerald-700"
                  }`}
                >
                  <IconCheck size={14} className="mt-0.5 shrink-0" />
                  {pwNotice.text}
                </p>
              )}

              <button
                type="submit"
                disabled={changingPw || !currentPassword || !newPassword || !confirmNewPassword}
                className="btn btn-secondary !py-2 !px-4 text-xs font-semibold w-full"
              >
                {changingPw ? "Đang đổi mật khẩu…" : "Đổi mật khẩu"}
              </button>
            </form>
          </section>

          {/* Thống kê hoạt động */}
          <section className="card p-6 bg-white shadow-sm border border-slate-200 space-y-4">
            <h3 className="text-base font-bold text-slate-900">Hoạt động du lịch</h3>
            <div className="grid grid-cols-3 gap-3 text-center">
              <Link
                href="/my-trips"
                className="p-3.5 rounded-xl bg-slate-50 hover:bg-brand-50 border border-slate-200 transition-colors group"
              >
                <IconRoute size={18} className="mx-auto text-brand-600 mb-1 group-hover:scale-110 transition-transform" />
                <p className="text-lg font-bold text-slate-900">{profile.stats.tripsCount}</p>
                <p className="text-[11px] text-slate-500">Chuyến đi</p>
              </Link>

              <Link
                href="/community"
                className="p-3.5 rounded-xl bg-slate-50 hover:bg-brand-50 border border-slate-200 transition-colors group"
              >
                <IconBook size={18} className="mx-auto text-indigo-600 mb-1 group-hover:scale-110 transition-transform" />
                <p className="text-lg font-bold text-slate-900">{profile.stats.postsCount}</p>
                <p className="text-[11px] text-slate-500">Bài viết</p>
              </Link>

              <Link
                href="/discover"
                className="p-3.5 rounded-xl bg-slate-50 hover:bg-brand-50 border border-slate-200 transition-colors group"
              >
                <IconStarFilled size={18} className="mx-auto text-amber-500 mb-1 group-hover:scale-110 transition-transform" />
                <p className="text-lg font-bold text-slate-900">{profile.stats.reviewsCount}</p>
                <p className="text-[11px] text-slate-500">Đánh giá</p>
              </Link>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
