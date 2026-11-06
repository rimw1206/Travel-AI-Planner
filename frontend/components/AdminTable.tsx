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

interface AdminTableProps<T> {
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T) => string;
  searchPlaceholder?: string;
  /** So khớp trên mọi cột chuỗi — truyền hàm để kiểm soát. */
  searchFn?: (row: T, query: string) => boolean;
  emptyTitle?: string;
  emptyDesc?: string;
  toolbar?: ReactNode;
  onEdit?: (row: T) => void;
  onDelete?: (row: T) => void;
  /** Số liệu tổng ở chân bảng. */
  footer?: ReactNode;
}

/**
 * Bảng admin generic: tìm kiếm, sort theo cột, toolbar, empty state.
 * Nhận `columns` tùy biến nên các trang places / itineraries / users /
 * reviews dùng chung một component.
 */
export default function AdminTable<T>({
  rows,
  columns,
  rowKey,
  searchPlaceholder = "Tìm kiếm…",
  searchFn,
  emptyTitle = "Không có dữ liệu",
  emptyDesc = "Thử thay đổi từ khóa tìm kiếm.",
  toolbar,
  onEdit,
  onDelete,
  footer,
}: AdminTableProps<T>) {
  const [query, setQuery] = useState("");
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    if (searchFn) return rows.filter((r) => searchFn(r, q));
    return rows.filter((r) =>
      columns.some((c) => {
        const v = c.sortValue?.(r);
        return typeof v === "string" ? v.toLowerCase().includes(q) : false;
      }),
    );
  }, [rows, query, searchFn, columns]);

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
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500">
            <IconSearch size={15} />
          </span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            className="field !py-2 !pl-9 !text-[13px]"
          />
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs tabular-nums text-slate-500">
            {sorted.length}/{rows.length} bản ghi
          </span>
          {toolbar}
        </div>
      </div>

      {/* Bảng */}
      {sorted.length > 0 ? (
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
                  <th scope="col" className="px-4 py-3 text-right text-[11px] font-semibold uppercase tracking-wide text-slate-500">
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
          <p className="text-sm font-semibold text-slate-900">{emptyTitle}</p>
          <p className="max-w-xs text-[13px] text-slate-500">{emptyDesc}</p>
          {query && (
            <button
              onClick={() => setQuery("")}
              className="btn btn-secondary mt-1 !py-1.5 !text-[13px]"
            >
              Xóa tìm kiếm
            </button>
          )}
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
