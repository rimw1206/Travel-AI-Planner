"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import { apiFetch } from "../lib/auth";
import { saveGuestToken } from "../lib/tripStorage";
import type { ApiTrip } from "../lib/tripMapper";
import {
  IconX,
  IconSparkles,
  IconPin,
  IconCalendar,
  IconUsers,
  IconWallet,
  IconRoute,
} from "./Icons";

export const POPULAR_CITIES = [
  "Đà Nẵng",
  "Đà Lạt",
  "Hà Nội",
  "TP. Hồ Chí Minh",
  "Hội An",
  "Sa Pa",
  "Phú Quốc",
  "Huế",
  "Nha Trang",
  "Ninh Bình",
  "Quy Nhơn",
  "Vũng Tàu",
  "Hạ Long",
  "Cần Thơ",
];

interface CreateTripModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated?: (trip: ApiTrip) => void;
  initialCity?: string;
}

export default function CreateTripModal({
  isOpen,
  onClose,
  onCreated,
  initialCity,
}: CreateTripModalProps) {
  const router = useRouter();
  const [city, setCity] = useState(initialCity || "Đà Nẵng");
  const [cityQuery, setCityQuery] = useState(initialCity || "Đà Nẵng");
  const [cityOpen, setCityOpen] = useState(false);
  const cityBoxRef = useRef<HTMLDivElement>(null);
  const [days, setDays] = useState(2);
  const [people, setPeople] = useState(1);
  const [title, setTitle] = useState("");
  const [budgetVnd, setBudgetVnd] = useState<number | "">("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Cập nhật city khi initialCity thay đổi
  useEffect(() => {
    if (initialCity) {
      setCity(initialCity);
      setCityQuery(initialCity);
      setTitle(`Khám phá ${initialCity} (${days} ngày)`);
    }
  }, [initialCity, days]);

  // Đóng dropdown thành phố khi click ra ngoài
  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (cityBoxRef.current && !cityBoxRef.current.contains(e.target as Node)) {
        setCityOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const filteredCities = useMemo(() => {
    const norm = (s: string) =>
      s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").trim();
    const q = norm(cityQuery);
    if (!q || q === norm(city)) return POPULAR_CITIES;
    return POPULAR_CITIES.filter((c) => norm(c).includes(q));
  }, [cityQuery, city]);

  // Reset form khi mở
  useEffect(() => {
    if (isOpen) {
      setError(null);
      if (initialCity && city !== initialCity) {
        setCity(initialCity);
      }
      if (!title) {
        setTitle(`Khám phá ${initialCity || city} (${days} ngày)`);
      }
    }
  }, [isOpen, city, days, initialCity]);

  // Đóng khi nhấn phím Escape
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    if (isOpen) {
      document.addEventListener("keydown", handleKeyDown);
    }
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    const tripTitle = title.trim() || `Khám phá ${city} (${days} ngày)`;

    try {
      const res = await apiFetch<{ data: ApiTrip; guestToken?: string }>("/trips", {
        method: "POST",
        json: {
          title: tripTitle,
          city,
          days: Number(days),
          people: Number(people),
          budgetCapVnd: budgetVnd ? Number(budgetVnd) : null,
          totalBudgetVnd: budgetVnd ? Number(budgetVnd) : null,
        },
      });

      if (res.guestToken) {
        saveGuestToken(res.guestToken);
      }

      onClose();

      if (onCreated) {
        onCreated(res.data);
      } else {
        router.push(`/?tripId=${res.data.id}`);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Không thể tạo lịch trình — vui lòng thử lại."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs animate-in fade-in"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative flex w-full max-w-lg flex-col rounded-2xl bg-white shadow-2xl ring-1 ring-slate-900/10"
      >
        {/* Header */}
        <div className="flex items-center justify-between rounded-t-2xl border-b border-slate-100 px-6 py-4.5 bg-gradient-to-r from-brand-50/50 via-white to-slate-50">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600 text-white shadow-xs">
              <IconRoute size={18} />
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Tự tạo lịch trình mới
              </h2>
              <p className="text-xs text-slate-500">
                Tự chọn điểm đến và sắp xếp lịch trình thủ công
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors"
          >
            <IconX size={18} />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4.5">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
              {error}
            </div>
          )}

          {/* Tên lịch trình */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Tên chuyến đi
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={`Khám phá ${city} (${days} ngày)`}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-800 placeholder:text-slate-400 focus:border-brand-500 focus:outline-hidden"
            />
          </div>

          {/* Điểm đến (Thành phố) — hỗ trợ gõ full-text tìm kiếm hoặc tự nhập */}
          <div ref={cityBoxRef} className="relative">
            <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center justify-between">
              <span>Điểm đến du lịch</span>
              <span className="text-[11px] font-normal text-slate-500">{POPULAR_CITIES.length} thành phố hỗ trợ</span>
            </label>
            <div className="relative">
              <input
                type="text"
                value={cityQuery}
                onFocus={() => setCityOpen(true)}
                onChange={(e) => {
                  const val = e.target.value;
                  setCityQuery(val);
                  setCityOpen(true);
                  if (val.trim()) {
                    setCity(val.trim());
                    setTitle(`Khám phá ${val.trim()} (${days} ngày)`);
                  }
                }}
                placeholder="Gõ tên thành phố (VD: Đà Lạt, Phú Quốc, Sa Pa...)"
                className="w-full rounded-xl border border-slate-200 bg-white pl-3.5 pr-14 py-2 text-sm font-medium text-slate-800 placeholder:text-slate-400 focus:border-brand-500 focus:outline-hidden"
              />
              <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
                {cityQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setCityQuery("");
                      setCityOpen(true);
                    }}
                    title="Xóa để tìm thành phố khác"
                    className="rounded px-1.5 py-0.5 text-xs text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  >
                    ✕
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setCityOpen((v) => !v)}
                  className="rounded px-1 py-0.5 text-[11px] text-slate-500 hover:bg-slate-100"
                >
                  {cityOpen ? "▲" : "▼"}
                </button>
              </div>
            </div>

            {cityOpen && (
              <div className="absolute left-0 right-0 z-30 mt-1 max-h-56 overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-lg">
                {filteredCities.length === 0 ? (
                  <div className="px-3.5 py-2.5 text-xs text-slate-500">
                    Không có trong danh sách gợi ý — sẽ dùng điểm đến &ldquo;{cityQuery}&rdquo; bạn vừa nhập.
                  </div>
                ) : (
                  filteredCities.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => {
                        setCity(c);
                        setCityQuery(c);
                        setTitle(`Khám phá ${c} (${days} ngày)`);
                        setCityOpen(false);
                      }}
                      className={`w-full px-3.5 py-2 text-left text-sm flex items-center justify-between transition-colors hover:bg-brand-50 ${
                        city === c ? "bg-brand-50/80 font-semibold text-brand-700" : "text-slate-700"
                      }`}
                    >
                      <span>{c}</span>
                      {city === c && <span className="text-xs text-brand-600">✓</span>}
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          {/* Số ngày & Số người */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1">
                <IconCalendar size={13} className="text-slate-500" />
                Số ngày đi
              </label>
              <div className="flex items-center rounded-xl border border-slate-200 overflow-hidden">
                <button
                  type="button"
                  onClick={() => {
                    const n = Math.max(1, days - 1);
                    setDays(n);
                    setTitle(`Khám phá ${city} (${n} ngày)`);
                  }}
                  className="px-3 py-2 text-slate-500 hover:bg-slate-50 transition-colors font-bold text-sm"
                >
                  -
                </button>
                <input
                  type="number"
                  min={1}
                  max={14}
                  value={days}
                  onChange={(e) => {
                    const val = Math.max(1, Math.min(14, Number(e.target.value) || 1));
                    setDays(val);
                    setTitle(`Khám phá ${city} (${val} ngày)`);
                  }}
                  className="w-full text-center py-2 text-sm font-bold text-slate-800 border-none focus:outline-hidden"
                />
                <button
                  type="button"
                  onClick={() => {
                    const n = Math.min(14, days + 1);
                    setDays(n);
                    setTitle(`Khám phá ${city} (${n} ngày)`);
                  }}
                  className="px-3 py-2 text-slate-500 hover:bg-slate-50 transition-colors font-bold text-sm"
                >
                  +
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1">
                <IconUsers size={13} className="text-slate-500" />
                Số người tham gia
              </label>
              <div className="flex items-center rounded-xl border border-slate-200 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setPeople(Math.max(1, people - 1))}
                  className="px-3 py-2 text-slate-500 hover:bg-slate-50 transition-colors font-bold text-sm"
                >
                  -
                </button>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={people}
                  onChange={(e) => setPeople(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
                  className="w-full text-center py-2 text-sm font-bold text-slate-800 border-none focus:outline-hidden"
                />
                <button
                  type="button"
                  onClick={() => setPeople(Math.min(20, people + 1))}
                  className="px-3 py-2 text-slate-500 hover:bg-slate-50 transition-colors font-bold text-sm"
                >
                  +
                </button>
              </div>
            </div>
          </div>

          {/* Hạn mức ngân sách tùy chọn */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center justify-between">
              <span className="flex items-center gap-1">
                <IconWallet size={13} className="text-slate-500" />
                Ngân sách dự kiến (VNĐ)
              </span>
              <span className="text-[11px] font-normal text-slate-500">Tùy chọn</span>
            </label>
            <input
              type="number"
              step={100000}
              value={budgetVnd}
              onChange={(e) => setBudgetVnd(e.target.value ? Number(e.target.value) : "")}
              placeholder="Ví dụ: 3000000 (3 triệu VNĐ)"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-800 placeholder:text-slate-400 focus:border-brand-500 focus:outline-hidden"
            />
          </div>

          {/* Gợi ý quy trình */}
          <div className="rounded-xl bg-slate-50 p-3 text-[11.5px] leading-relaxed text-slate-600 border border-slate-200/80">
            💡 <strong>Mẹo:</strong> Sau khi tạo, lịch trình sẽ mở ra khung thời gian từng ngày. Bạn có thể tự do thêm quán ăn, điểm tham quan từ kho dữ liệu hoặc nhờ trợ lý AI gợi ý bổ sung bất cứ lúc nào!
          </div>

          {/* Action buttons */}
          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="btn btn-secondary !py-2 text-xs"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="btn btn-primary !py-2 text-xs shadow-xs"
            >
              {submitting ? "Đang tạo lịch trình…" : "Tạo lịch trình ngay →"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
