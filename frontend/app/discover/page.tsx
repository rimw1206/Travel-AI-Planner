"use client";

import { useEffect, useState, useRef } from "react";
import Link from "next/link";
import SiteHeader from "../../components/SiteHeader";
import PlaceCard, { CATEGORY_STYLE, FALLBACK_STYLE } from "../../components/PlaceCard";
import Pagination from "../../components/Pagination";
import {
  IconSearch,
  IconFilter,
  IconGrid,
  IconList,
  IconPin,
  IconStarFilled,
  IconAlert,
  IconSparkles,
  IconRoute,
} from "../../components/Icons";
import { CITIES, CATEGORIES, CITY_METAS } from "../../lib/mockPlaces";
import { apiFetch } from "../../lib/auth";
import type { Place, Paginated } from "../../lib/types";

type SortKey = "-popularity" | "-rating" | "avgPriceVnd";

const SORT_OPTIONS: Array<{ value: SortKey; label: string }> = [
  { value: "-popularity", label: "Phổ biến nhất" },
  { value: "-rating", label: "Đánh giá cao" },
  { value: "avgPriceVnd", label: "Giá thấp → cao" },
];

const EMPTY: Paginated<Place> = {
  data: [],
  pagination: { page: 1, limit: 9, total: 0, pages: 1 },
};

/**
 * Trang Khám phá — lọc & tìm kiếm địa điểm.
 * Chuẩn hóa thiết kế theo The Precision Field Guide.
 */
export default function DiscoverPage() {
  const [category, setCategory] = useState<string>("");
  const [city, setCity] = useState<string>("");
  const [minRating, setMinRating] = useState<number>(0);
  const [maxPrice, setMaxPrice] = useState<number | undefined>(undefined);
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<SortKey>("-popularity");
  const [page, setPage] = useState(1);
  const [view, setView] = useState<"grid" | "list">("grid");
  const [showFilters, setShowFilters] = useState(true);
  const [cityDropdownOpen, setCityDropdownOpen] = useState(false);
  const [citySearchTerm, setCitySearchTerm] = useState("");
  const cityDropdownRef = useRef<HTMLDivElement>(null);

  const POPULAR_CITIES = ["Đà Nẵng", "Đà Lạt", "Hà Nội", "TP. Hồ Chí Minh", "Phú Quốc"];

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (cityDropdownRef.current && !cityDropdownRef.current.contains(e.target as Node)) {
        setCityDropdownOpen(false);
      }
    }
    if (cityDropdownOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [cityDropdownOpen]);

  const [result, setResult] = useState<Paginated<Place>>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const LIMIT = 9;

  // Đọc query param khởi tạo khi người dùng truy cập từ URL (VD: /discover?city=Phú Quốc)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const qCity = params.get("city");
    const qCat = params.get("category");
    const qSearch = params.get("search");
    if (qCity) setCity(qCity);
    if (qCat) setCategory(qCat);
    if (qSearch) setSearch(qSearch);
  }, []);

  const selectCity = (newCity: string) => {
    setCity(newCity);
    setPage(1);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (newCity) url.searchParams.set("city", newCity);
      else url.searchParams.delete("city");
      window.history.replaceState({}, "", url.toString());
    }
  };

  const selectCategory = (newCat: string) => {
    setCategory(newCat);
    setPage(1);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (newCat) url.searchParams.set("category", newCat);
      else url.searchParams.delete("category");
      window.history.replaceState({}, "", url.toString());
    }
  };

  useEffect(() => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      const params = new URLSearchParams();
      if (category) params.set("category", category);
      if (city) params.set("city", city);
      if (minRating) params.set("minRating", String(minRating));
      if (maxPrice !== undefined) params.set("maxPrice", String(maxPrice));
      if (search.trim()) params.set("search", search.trim());
      params.set("sort", sort);
      params.set("page", String(page));
      params.set("limit", String(LIMIT));

      setLoading(true);
      apiFetch<Paginated<Place>>(`/destinations?${params.toString()}`, {
        signal: ctrl.signal,
      })
        .then((res) => {
          setResult({
            data: res.data ?? [],
            pagination: res.pagination ?? EMPTY.pagination,
          });
          setError(null);
        })
        .catch((err) => {
          if (err instanceof DOMException && err.name === "AbortError") return;
          setError(
            err instanceof Error ? err.message : "Không tải được địa điểm",
          );
        })
        .finally(() => {
          if (!ctrl.signal.aborted) setLoading(false);
        });
    }, 300); // debounce gõ tìm kiếm

    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [category, city, minRating, maxPrice, search, sort, page]);

  const activeFilters =
    (category ? 1 : 0) +
    (city ? 1 : 0) +
    (minRating ? 1 : 0) +
    (maxPrice !== undefined ? 1 : 0);

  function resetFilters() {
    setCategory("");
    setCity("");
    setMinRating(0);
    setMaxPrice(undefined);
    setSearch("");
    setPage(1);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.delete("city");
      url.searchParams.delete("category");
      url.searchParams.delete("search");
      window.history.replaceState({}, "", url.toString());
    }
  }

  /** Đổi bộ lọc → quay về trang 1 (tránh đang ở trang 3 mà bộ lọc rỗng). */
  function applyAndReset(fn: () => void) {
    fn();
    setPage(1);
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <SiteHeader active="/discover" />

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {/* Header */}
        <div className="max-w-2xl">
          <div className="mb-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700 shadow-2xs">
              Khám phá điểm đến
            </span>
          </div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl [text-wrap:balance]">
            Địa điểm theo thành phố
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600 [text-wrap:pretty]">
            Tuyển chọn 470+ địa điểm đặc sắc tại 14 thành phố du lịch hàng đầu Việt Nam. Lọc theo sở thích và ngân sách để tạo chuyến đi lý tưởng.
          </p>
        </div>

        {/* City Highlight Banner khi có thành phố được chọn */}
        {city && CITY_METAS[city] && (
          <div className="mt-4 relative overflow-hidden rounded-2xl border border-slate-200/80 shadow-md">
            <div className="absolute inset-0">
              <img
                src={CITY_METAS[city].image}
                alt={city}
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-slate-950/90 via-slate-900/75 to-slate-900/40" />
            </div>
            <div className="relative z-10 flex flex-col justify-between gap-4 p-5 sm:p-6 sm:flex-row sm:items-center">
              <div className="max-w-2xl text-white">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-white/20 backdrop-blur-md px-3 py-1 text-xs font-semibold text-white mb-2">
                  <IconSparkles size={13} className="text-amber-300" />
                  {CITY_METAS[city].badge}
                </div>
                <h2 className="text-xl font-bold tracking-tight sm:text-2xl">
                  Khám phá {city}
                </h2>
                <p className="mt-1 text-sm text-slate-200 leading-relaxed">
                  {CITY_METAS[city].tagline}
                </p>
                <div className="mt-2.5 flex items-center gap-3 text-xs text-slate-300">
                  <span>📍 {loading ? "…" : result.pagination.total} địa điểm phù hợp</span>
                  <span>•</span>
                  <span>⭐ Điểm du lịch hấp dẫn</span>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Link
                  href={`/planner?destination=${encodeURIComponent(city)}`}
                  className="btn bg-brand-500 hover:bg-brand-600 text-white border-none shadow-md inline-flex items-center gap-1.5 text-xs font-semibold py-2 px-3.5"
                >
                  <IconRoute size={15} />
                  Lên lịch trình {city}
                </Link>
                <button
                  type="button"
                  onClick={() => selectCity("")}
                  className="rounded-lg bg-white/15 hover:bg-white/25 text-white px-3 py-2 text-xs font-medium backdrop-blur-sm transition-colors"
                >
                  Bỏ chọn
                </button>
              </div>
            </div>
          </div>
        )}

        <h2 className="sr-only">Danh sách địa điểm khám phá</h2>

        {/* Thanh tìm kiếm + sắp xếp */}
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500">
              <IconSearch size={16} />
            </span>
            <input
              type="search"
              value={search}
              onChange={(e) => applyAndReset(() => setSearch(e.target.value))}
              placeholder="Tìm theo tên địa điểm…"
              aria-label="Tìm địa điểm"
              className="field !pl-9"
            />
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="sort" className="sr-only">
              Sắp xếp
            </label>
            <select
              id="sort"
              value={sort}
              onChange={(e) =>
                applyAndReset(() => setSort(e.target.value as SortKey))
              }
              className="field !w-auto"
            >
              {SORT_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>

            <button
              onClick={() => setShowFilters((v) => !v)}
              aria-expanded={showFilters}
              className={`btn ${showFilters ? "btn-primary" : "btn-secondary"}`}
            >
              <IconFilter size={15} />
              Bộ lọc
              {activeFilters > 0 && (
                <span className="ml-0.5 rounded-full bg-white/25 px-1.5 text-[11px] font-semibold">
                  {activeFilters}
                </span>
              )}
            </button>

            <div className="hidden rounded-lg border border-slate-200 bg-slate-100 p-1 sm:flex">
              {(
                [
                  ["grid", IconGrid],
                  ["list", IconList],
                ] as Array<["grid" | "list", (p: { size?: number }) => JSX.Element]>
              ).map(([key, Icon]) => (
                <button
                  key={key}
                  onClick={() => setView(key)}
                  aria-label={key === "grid" ? "Xem lưới" : "Xem danh sách"}
                  aria-pressed={view === key}
                  className={`rounded-md p-1.5 transition-colors ${
                    view === key
                      ? "bg-white text-brand-700 shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <Icon size={15} />
                </button>
              ))}
            </div>
          </div>
        </div>

        {error && (
          <p
            role="alert"
            className="mt-4 flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-800"
          >
            <IconAlert size={15} />
            {error}
          </p>
        )}

        {showFilters && (
          <section className="card mt-4 p-5" aria-label="Bộ lọc">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold text-slate-800">Bộ lọc nhanh</p>
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium text-slate-600">
                {city && <span className="rounded-full border border-brand-200 bg-brand-50 px-2 py-1 text-brand-700">{city}</span>}
                {category && <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-1 text-slate-700">{category}</span>}
                {maxPrice !== undefined && <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-1 text-slate-700">≤ {maxPrice.toLocaleString("vi-VN")} ₫</span>}
              </div>
            </div>
            <div className="grid grid-cols-1 gap-5 md:grid-cols-4">
              {/* Danh mục */}
              <fieldset>
                <legend className="eyebrow mb-2 text-slate-600">Danh mục</legend>
                <div className="flex flex-wrap gap-1.5">
                  <FilterChip
                    active={!category}
                    onClick={() => selectCategory("")}
                    label="Tất cả"
                  />
                  {CATEGORIES.map((c) => {
                    const s = CATEGORY_STYLE[c] ?? FALLBACK_STYLE;
                    return (
                      <FilterChip
                        key={c}
                        active={category === c}
                        onClick={() => selectCategory(category === c ? "" : c)}
                        label={s.label}
                      />
                    );
                  })}
                </div>
              </fieldset>

              {/* Thành phố */}
              <fieldset>
                <legend className="eyebrow mb-2 text-slate-600">Thành phố</legend>
                <div className="flex flex-wrap items-center gap-1.5">
                  <FilterChip
                    active={!city}
                    onClick={() => selectCity("")}
                    label="Tất cả"
                  />
                  {POPULAR_CITIES.map((c) => (
                    <FilterChip
                      key={c}
                      active={city === c}
                      onClick={() => selectCity(city === c ? "" : c)}
                      label={c}
                    />
                  ))}
                  {/* Nếu thành phố đang chọn không thuộc nhóm phổ biến */}
                  {city && !POPULAR_CITIES.includes(city) && (
                    <FilterChip
                      active={true}
                      onClick={() => selectCity("")}
                      label={`✓ ${city}`}
                    />
                  )}

                  {/* Nút ... mở tìm kiếm các thành phố khác */}
                  <div className="relative inline-block" ref={cityDropdownRef}>
                    <button
                      type="button"
                      onClick={() => {
                        setCityDropdownOpen((prev) => !prev);
                        setCitySearchTerm("");
                      }}
                      title="Xem thêm hoặc tìm kiếm thành phố khác"
                      className={`h-7 px-2.5 rounded-full text-xs font-semibold border transition-all flex items-center gap-1 ${
                        cityDropdownOpen
                          ? "border-brand-500 bg-brand-50 text-brand-700 ring-2 ring-brand-100"
                          : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50"
                      }`}
                    >
                      <span>…</span>
                      <IconSearch size={11} className="text-slate-400" />
                    </button>

                    {/* Popover tìm kiếm thành phố */}
                    {cityDropdownOpen && (
                      <div className="absolute left-0 top-full mt-1.5 z-30 w-56 rounded-xl border border-slate-200 bg-white p-2.5 shadow-xl ring-1 ring-black/5 animate-in fade-in zoom-in-95 duration-150">
                        <div className="relative mb-2">
                          <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400">
                            <IconSearch size={13} />
                          </span>
                          <input
                            type="text"
                            autoFocus
                            value={citySearchTerm}
                            onChange={(e) => setCitySearchTerm(e.target.value)}
                            placeholder="Tìm thành phố..."
                            className="w-full rounded-lg border border-slate-200 pl-8 pr-2.5 py-1 text-xs text-slate-800 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none"
                          />
                        </div>
                        <div className="max-h-48 overflow-y-auto space-y-0.5">
                          {CITIES.filter((c) =>
                            c.toLowerCase().includes(citySearchTerm.toLowerCase()),
                          ).map((c) => {
                            const isSelected = city === c;
                            return (
                              <button
                                key={c}
                                type="button"
                                onClick={() => {
                                  selectCity(c);
                                  setCityDropdownOpen(false);
                                }}
                                className={`w-full text-left px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors flex items-center justify-between ${
                                  isSelected
                                    ? "bg-brand-50 text-brand-700 font-semibold"
                                    : "text-slate-700 hover:bg-slate-50"
                                }`}
                              >
                                <span>{c}</span>
                                {isSelected && <span className="text-brand-600">✓</span>}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </fieldset>

              {/* Đánh giá tối thiểu */}
              <fieldset>
                <legend className="eyebrow mb-2 text-slate-600">
                  Đánh giá tối thiểu
                </legend>
                <div className="flex flex-wrap gap-1.5">
                  <FilterChip
                    active={minRating === 0}
                    onClick={() => applyAndReset(() => setMinRating(0))}
                    label="Tất cả"
                  />
                  {[4, 4.5].map((r) => (
                    <FilterChip
                      key={r}
                      active={minRating === r}
                      onClick={() =>
                        applyAndReset(() => setMinRating(minRating === r ? 0 : r))
                      }
                      label={
                        <span className="inline-flex items-center gap-1 font-semibold">
                          <IconStarFilled size={11} className="text-amber-500" />
                          {r}+
                        </span>
                      }
                    />
                  ))}
                </div>
              </fieldset>

              {/* Ngân sách */}
              <fieldset>
                <legend className="eyebrow mb-2 text-slate-600">
                  Ngân sách / lượt
                </legend>
                <div className="flex flex-wrap gap-1.5">
                  <FilterChip
                    active={maxPrice === undefined}
                    onClick={() => applyAndReset(() => setMaxPrice(undefined))}
                    label="Không giới hạn"
                  />
                  <FilterChip
                    active={maxPrice === 100_000}
                    onClick={() =>
                      applyAndReset(() =>
                        setMaxPrice(maxPrice === 100_000 ? undefined : 100_000),
                      )
                    }
                    label="≤ 100k"
                  />
                  <FilterChip
                    active={maxPrice === 500_000}
                    onClick={() =>
                      applyAndReset(() =>
                        setMaxPrice(maxPrice === 500_000 ? undefined : 500_000),
                      )
                    }
                    label="≤ 500k"
                  />
                  <FilterChip
                    active={maxPrice === 0}
                    onClick={() =>
                      applyAndReset(() => setMaxPrice(maxPrice === 0 ? undefined : 0))
                    }
                    label="Miễn phí"
                  />
                </div>
              </fieldset>
            </div>

            {/* Hàng tóm tắt bộ lọc */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <p className="text-sm text-slate-700">
                <span className="font-semibold text-slate-900">
                  {loading ? "…" : result.pagination.total}
                </span>{" "}
                địa điểm phù hợp
                {activeFilters > 0 && (
                  <span className="text-slate-500"> · {activeFilters} bộ lọc đang bật</span>
                )}
              </p>
              {activeFilters > 0 && (
                <button onClick={resetFilters} className="btn btn-ghost !py-1.5 text-[13px]">
                  Xóa tất cả bộ lọc
                </button>
              )}
            </div>
          </section>
        )}

        {/* Thẻ địa điểm */}
        {result.data.length > 0 ? (
          <>
            <div
              className={`mt-6 grid gap-5 ${
                view === "grid"
                  ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"
                  : "grid-cols-1"
              }`}
            >
              {result.data.map((p) => (
                <PlaceCard key={p.id} place={p} />
              ))}
            </div>

            {/* Phân trang */}
            {result.pagination.pages > 1 && (
              <Pagination
                currentPage={page}
                totalPages={result.pagination.pages}
                onPageChange={setPage}
              />
            )}
          </>
        ) : (
          /* Empty state */
          <div className="card mt-6 flex flex-col items-center gap-3 border-dashed px-6 py-16 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-slate-100 text-slate-500">
              <IconPin size={26} />
            </span>
            <h2 className="text-lg font-semibold text-slate-900 [text-wrap:balance]">
              {loading ? "Đang tải địa điểm…" : "Không tìm thấy địa điểm nào"}
            </h2>
            <p className="max-w-sm text-sm leading-relaxed text-slate-600 [text-wrap:pretty]">
              Thử nới lỏng bộ lọc hoặc đổi từ khóa tìm kiếm.
            </p>
            <button onClick={resetFilters} className="btn btn-primary mt-1">
              Xóa bộ lọc
            </button>
          </div>
        )}

      </main>
    </div>
  );
}

function FilterChip({
  active,
  onClick,
  label,
}: {
  active: boolean;
  onClick: () => void;
  label: string | JSX.Element;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`rounded-lg border px-2.5 py-1.5 text-[12.5px] font-medium transition-colors ${
        active
          ? "border-brand-300 bg-brand-50 text-brand-700"
          : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
      }`}
    >
      {label}
    </button>
  );
}
