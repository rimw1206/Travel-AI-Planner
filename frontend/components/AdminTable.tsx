"use client";

import { useMemo, useState, type ReactNode } from "react";
import { IconSearch, IconList } from "./Icons";

/** Cột bảng — `render` tùy ý để format ô. */
export interface Column<T> {
  key: string;
  header: string;
  /** Căn phải (số, tiền). */
  align?: "left" | "right";
  /** Dùng để sort. */
  sortValue?: (row: T) => string | number;
  render: (row: T) => ReactNode;
  /** Ẩn trên mobile. */
  hideOnMobile?: boolean;
}

export interface AdminPagination {
  page: number;
  pages: number;
  total: number;
  limit?: number;
  onPageChange: (newPage: number) => void;
}

interface AdminTableProps<T> {
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T) => string;
  searchPlaceholder?: string;
  /** So khớp trên mọi cột chuỗi — truyền hàm để kiểm soát client-side */
  searchFn?: (row: T, query: string) => boolean;
  emptyTitle?: string;
  emptyDesc?: string;
  emptyMessage?: string;
  toolbar?: ReactNode;
  onEdit?: (row: T) => void;
  onDelete?: (row: T) => void;
  /** Số liệu tổng ở chân bảng */
  footer?: ReactNode;
  /** Hỗ trợ tìm kiếm từ phía Server */
  searchValue?: string;
  onSearchChange?: (val: string) => void;
  serverSearch?: boolean;
  /** Hỗ trợ phân trang Server-side */
  pagination?: AdminPagination;
  loading?: boolean;
}

/**
 * Bảng admin generic: tìm kiếm (client hoặc server), sort theo cột, toolbar, empty state, pagination.
 */
export default function AdminTable<T>({
  rows,
  columns,
  rowKey,
  searchPlaceholder = "Tìm kiếm…",
  searchFn,
  emptyTitle = "Không có dữ liệu",
  emptyDesc = "Thử thay đổi từ khóa tìm kiếm.",
  emptyMessage,
  toolbar,
  onEdit,
  onDelete,
  footer,
  searchValue,
  onSearchChange,
  serverSearch = false,
  pagination,
  loading = false,
}: AdminTableProps<T>) {
  const [internalQuery, setInternalQuery] = useState("");
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  const query = serverSearch ? (searchValue ?? "") : internalQuery;

  const handleQueryChange = (val: string) => {
    if (serverSearch) {
      onSearchChange?.(val);
    } else {
      setInternalQuery(val);
    }
  };

  const filtered = useMemo(() => {
    if (serverSearch) return rows;
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    if (searchFn) return rows.filter((r) => searchFn(r, q));
    return rows.filter((r) =>
      columns.some((c) => {
        const v = c.sortValue?.(r);
        return typeof v === "string" ? v.toLowerCase().includes(q) : false;
      })
    );
  }, [rows, query, searchFn, columns, serverSearch]);

  const sorted = useMemo(() => {
    if (!sortKey) return filtered;
    const col = columns.find((c) => c.key === sortKey);
    if (!col?.sortValue) return filtered;
    const get = col.sortValue;
    return [...filtered].sort((a, b) => {
      const av = get(a);
      const bv = get(b);
      const cmp =
        typeof av === "number" && typeof bv === "number"
          ? av - bv
          : String(av).localeCompare(String(bv), "vi");
      return sortDir === "asc" ? cmp : -cmp;
    });
  }, [filtered, sortKey, sortDir, columns]);

  function toggleSort(col: Column<T>) {
    if (!col.sortValue) return;
    if (sortKey === col.key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(col.key);
      setSortDir("desc");
    }
  }

  const hasActions = Boolean(onEdit || onDelete);

  return (
    <div className="card overflow-hidden">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 border-b border-slate-100 bg-slate-50/70 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-xs">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
            <IconSearch size={15} />
          </span>
          <input
            type="search"
            value={query}
            onChange={(e) => handleQueryChange(e.target.value)}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            className="field !py-2 !pl-9 !text-[13px]"
          />
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs tabular-nums text-slate-500">
            {pagination
              ? `Hiển thị ${rows.length}/${pagination.total} bản ghi`
              : `${sorted.length}/${rows.length} bản ghi`}
          </span>
          {toolbar}
        </div>
      </div>

      {/* Bảng */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-16 text-slate-400">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-brand-500 border-t-transparent" />
          <p className="mt-3 text-xs">Đang tải dữ liệu…</p>
        </div>
      ) : sorted.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-100 bg-white">
              <tr>
                {columns.map((c) => {
                  const active = sortKey === c.key;
                  return (
                    <th
                      key={c.key}
                      scope="col"
                      className={`px-4 py-3 text-[11px] font-semibold uppercase tracking-wide ${
                        c.align === "right" ? "text-right" : "text-left"
                      } ${c.hideOnMobile ? "hidden md:table-cell" : ""} ${
                        active ? "text-brand-600" : "text-slate-500"
                      }`}
                    >
                      {c.sortValue ? (
                        <button
                          onClick={() => toggleSort(c)}
                          className="inline-flex items-center gap-1 uppercase tracking-wide transition-colors hover:text-slate-700"
                          aria-sort={
                            active
                              ? sortDir === "asc"
                                ? "ascending"
                                : "descending"
                              : undefined
                          }
                        >
                          {c.header}
                          <span className="text-[11px]">
                            {active ? (sortDir === "asc" ? "▲" : "▼") : "◆"}
                          </span>
                        </button>
                      ) : (
                        c.header
                      )}
                    </th>
                  );
                })}

                {hasActions && (
                  <th
                    scope="col"
                    className="px-4 py-3 text-right text-[11px] font-semibold uppercase tracking-wide text-slate-500"
                  >
                    Thao tác
                  </th>
                )}
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {sorted.map((row) => (
                <tr key={rowKey(row)} className="transition-colors hover:bg-slate-50/70">
                  {columns.map((c) => (
                    <td
                      key={c.key}
                      className={`px-4 py-3 align-middle ${
                        c.align === "right" ? "text-right" : "text-left"
                      } ${c.hideOnMobile ? "hidden md:table-cell" : ""}`}
                    >
                      {c.render(row)}
                    </td>
                  ))}

                  {hasActions && (
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {onEdit && (
                          <button
                            onClick={() => onEdit(row)}
                            className="rounded-md border border-slate-200 px-2 py-1 text-xs font-medium text-slate-600 transition-colors hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700"
                          >
                            Sửa
                          </button>
                        )}
                        {onDelete && (
                          <button
                            onClick={() => onDelete(row)}
                            className="rounded-md border border-slate-200 px-2 py-1 text-xs font-medium text-slate-600 transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600"
                          >
                            Xóa
                          </button>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        /* Empty state */
        <div className="flex flex-col items-center gap-2 px-6 py-14 text-center">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-500">
            <IconList size={20} />
          </span>
          <p className="text-sm font-semibold text-slate-900">{emptyMessage || emptyTitle}</p>
          <p className="max-w-xs text-[13px] text-slate-500">{emptyDesc}</p>
          {query && (
            <button
              onClick={() => handleQueryChange("")}
              className="btn btn-secondary mt-1 !py-1.5 !text-[13px]"
            >
              Xóa tìm kiếm
            </button>
          )}
        </div>
      )}

      {/* Thanh phân trang Server-side */}
      {pagination && pagination.pages > 1 && (
        <div className="flex flex-col gap-3 border-t border-slate-100 bg-slate-50/50 px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between">
          <span className="text-slate-500">
            Trang <strong className="font-semibold text-slate-800">{pagination.page}</strong> /{" "}
            {pagination.pages} (Tổng {pagination.total} bản ghi)
          </span>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={pagination.page <= 1 || loading}
              onClick={() => pagination.onPageChange(Math.max(1, pagination.page - 1))}
              className="btn btn-secondary px-2.5 py-1 text-xs disabled:opacity-40"
            >
              ← Trước
            </button>

            {/* Các số trang xung quanh */}
            {Array.from({ length: pagination.pages }, (_, i) => i + 1)
              .filter(
                (p) =>
                  p === 1 ||
                  p === pagination.pages ||
                  Math.abs(p - pagination.page) <= 1
              )
              .map((p, idx, arr) => {
                const prev = arr[idx - 1];
                const hasGap = prev && p - prev > 1;
                return (
                  <span key={p} className="flex items-center gap-1">
                    {hasGap && <span className="px-1 text-slate-400">…</span>}
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => pagination.onPageChange(p)}
                      className={`h-7 w-7 rounded-md font-medium text-xs transition-colors ${
                        p === pagination.page
                          ? "bg-brand-600 text-white shadow-sm"
                          : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                      }`}
                    >
                      {p}
                    </button>
                  </span>
                );
              })}

            <button
              type="button"
              disabled={pagination.page >= pagination.pages || loading}
              onClick={() => pagination.onPageChange(Math.min(pagination.pages, pagination.page + 1))}
              className="btn btn-secondary px-2.5 py-1 text-xs disabled:opacity-40"
            >
              Sau →
            </button>
          </div>
        </div>
      )}

      {footer && (
        <div className="border-t border-slate-100 bg-slate-50/50 px-4 py-3 text-xs text-slate-500">
          {footer}
        </div>
      )}
    </div>
  );
}
