"use client";

import { useEffect, useState } from "react";
import SiteHeader from "../../components/SiteHeader";
import PlaceCard, { CATEGORY_STYLE, FALLBACK_STYLE } from "../../components/PlaceCard";
import {
  IconSearch,
  IconFilter,
  IconGrid,
  IconList,
  IconPin,
  IconStarFilled,
  IconTrend,
  IconAlert,
} from "../../components/Icons";
import { CITIES, CATEGORIES } from "../../lib/mockPlaces";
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
 *
 * Dữ liệu thật từ PostgreSQL qua `GET /api/destinations` với đúng bộ query
 * param backend hỗ trợ (category, city, minRating, maxPrice, search, sort,
 * page) — xem backend/src/controllers/placeController.ts.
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

  const [result, setResult] = useState<Paginated<Place>>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const LIMIT = 9;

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
          <p className="eyebrow text-brand-600">Khám phá</p>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Địa điểm theo thành phố
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
            Dữ liệu từ PostgreSQL qua{" "}
            <code className="rounded bg-slate-200/70 px-1 py-0.5 font-mono text-[11px] text-slate-700">
              GET /api/destinations
            </code>{" "}
            — lọc theo danh mục, thành phố, đánh giá và ngân sách.
          </p>
        </div>

        {/* Thanh tìm kiếm + sắp xếp */}
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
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
                <span className="ml-0.5 rounded-full bg-white/25 px-1.5 text-[11px]">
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
                      : "text-slate-500 hover:text-slate-700"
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

        {/* Bộ lọc */}
        {showFilters && (
          <section className="card mt-4 p-5" aria-label="Bộ lọc">
            <div className="grid grid-cols-1 gap-5 md:grid-cols-4">
              {/* Danh mục */}
              <fieldset>
                <legend className="eyebrow mb-2 text-slate-500">Danh mục</legend>
                <div className="flex flex-wrap gap-1.5">
                  <FilterChip
                    active={!category}
                    onClick={() => applyAndReset(() => setCategory(""))}
                    label="Tất cả"
                  />
                  {CATEGORIES.map((c) => {
                    const s = CATEGORY_STYLE[c] ?? FALLBACK_STYLE;
                    return (
                      <FilterChip
                        key={c}
                        active={category === c}
                        onClick={() =>
                          applyAndReset(() =>
                            setCategory(category === c ? "" : c),
                          )
                        }
                        label={s.label}
                      />
                    );
                  })}
                </div>
              </fieldset>

              {/* Thành phố */}
              <fieldset>
                <legend className="eyebrow mb-2 text-slate-500">Thành phố</legend>
                <div className="flex flex-wrap gap-1.5">
                  <FilterChip
                    active={!city}
                    onClick={() => applyAndReset(() => setCity(""))}
                    label="Tất cả"
                  />
                  {CITIES.map((c) => (
                    <FilterChip
                      key={c}
                      active={city === c}
                      onClick={() =>
                        applyAndReset(() => setCity(city === c ? "" : c))
                      }
                      label={c}
                    />
                  ))}
                </div>
              </fieldset>

              {/* Đánh giá tối thiểu */}
              <fieldset>
                <legend className="eyebrow mb-2 text-slate-500">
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
                        <span className="inline-flex items-center gap-1">
                          <IconStarFilled size={11} className="text-amber-400" />
                          {r}+
                        </span>
                      }
                    />
                  ))}
                </div>
              </fieldset>

              {/* Ngân sách */}
              <fieldset>
                <legend className="eyebrow mb-2 text-slate-500">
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
              <p className="text-sm text-slate-600">
                <span className="font-semibold text-slate-900">
                  {loading ? "…" : result.pagination.total}
                </span>{" "}
                địa điểm phù hợp
                {activeFilters > 0 && (
                  <span className="text-slate-400"> · {activeFilters} bộ lọc đang bật</span>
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
              <nav
                className="mt-8 flex items-center justify-center gap-2"
                aria-label="Phân trang"
              >
                <button
                  onClick={() => setPage((p) => Math.max(p - 1, 1))}
                  disabled={page === 1}
                  className="btn btn-secondary !px-3"
                >
                  Trước
                </button>

                {Array.from({ length: result.pagination.pages }, (_, i) => i + 1).map(
                  (n) => (
                    <button
                      key={n}
                      onClick={() => setPage(n)}
                      aria-current={page === n ? "page" : undefined}
                      className={`h-9 w-9 rounded-lg text-sm font-semibold transition-colors ${
                        page === n
                          ? "bg-brand-600 text-white"
                          : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                      }`}
                    >
                      {n}
                    </button>
                  ),
                )}

                <button
                  onClick={() =>
                    setPage((p) => Math.min(p + 1, result.pagination.pages))
                  }
                  disabled={page === result.pagination.pages}
                  className="btn btn-secondary !px-3"
                >
                  Sau
                </button>
              </nav>
            )}
          </>
        ) : (
          /* Empty state */
          <div className="card mt-6 flex flex-col items-center gap-3 border-dashed px-6 py-16 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-slate-100 text-slate-400">
              <IconPin size={26} />
            </span>
            <h2 className="text-lg font-semibold text-slate-900">
              {loading ? "Đang tải địa điểm…" : "Không tìm thấy địa điểm nào"}
            </h2>
            <p className="max-w-sm text-sm leading-relaxed text-slate-500">
              Thử nới lỏng bộ lọc hoặc đổi từ khóa tìm kiếm.
            </p>
            <button onClick={resetFilters} className="btn btn-primary mt-1">
              Xóa bộ lọc
            </button>
          </div>
        )}

        {/* Ghi chú kỹ thuật */}
        <div className="mt-10 rounded-xl border border-slate-200 bg-white p-5">
          <p className="eyebrow flex items-center gap-1.5 text-slate-400">
            <IconTrend size={12} /> Nguồn dữ liệu
          </p>
          <p className="mt-2 text-[13px] leading-relaxed text-slate-600">
            Địa điểm đọc trực tiếp từ bảng{" "}
            <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px]">
              Place
            </code>{" "}
            trong PostgreSQL ({result.pagination.total} bản ghi khớp bộ lọc hiện
            tại). Giá hiển thị kèm{" "}
            <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px]">
              priceSource
            </code>{" "}
            để phân biệt giá đã xác minh bằng grounding với giá ước lượng offline
            — đúng nguyên tắc trong architecture.md mục 5.
          </p>
        </div>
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
          : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50"
      }`}
    >
      {label}
    </button>
  );
}
