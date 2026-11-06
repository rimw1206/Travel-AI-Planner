import React, { useState } from "react";

interface PaginationProps {
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
}

export default function Pagination({
  currentPage,
  totalPages,
  onPageChange,
}: PaginationProps) {
  const [jumpPage, setJumpPage] = useState("");
  const [showJumpDialog, setShowJumpDialog] = useState<"prev" | "next" | null>(
    null
  );

  if (totalPages <= 1) return null;

  // Tính toán các mẩu trang hiển thị
  const getPageNumbers = () => {
    // Nếu tổng số trang nhỏ (<= 7), hiển thị tất cả
    if (totalPages <= 7) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }

    const pages: (number | "left-ellipsis" | "right-ellipsis")[] = [];
    const showEllipsisStart = currentPage > 4;
    const showEllipsisEnd = currentPage < totalPages - 3;

    pages.push(1);

    if (showEllipsisStart) {
      pages.push("left-ellipsis");
    }

    let start = Math.max(2, currentPage - 1);
    let end = Math.min(totalPages - 1, currentPage + 1);

    if (!showEllipsisStart) {
      end = 4;
    }
    if (!showEllipsisEnd) {
      start = totalPages - 3;
    }

    for (let i = start; i <= end; i++) {
      pages.push(i);
    }

    if (showEllipsisEnd) {
      pages.push("right-ellipsis");
    }

    pages.push(totalPages);
    return pages;
  };

  const handleJumpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const p = parseInt(jumpPage, 10);
    if (!isNaN(p) && p >= 1 && p <= totalPages) {
      onPageChange(p);
      setShowJumpDialog(null);
      setJumpPage("");
    }
  };

  const pages = getPageNumbers();

  return (
    <nav
      className="mt-8 flex flex-wrap items-center justify-center gap-1.5 sm:gap-2"
      aria-label="Phân trang"
    >
      {/* Nút Trước */}
      <button
        type="button"
        onClick={() => onPageChange(Math.max(currentPage - 1, 1))}
        disabled={currentPage === 1}
        className="btn btn-secondary !px-3 !py-1.5 text-xs sm:text-sm font-medium disabled:opacity-40 disabled:cursor-not-allowed"
      >
        Trước
      </button>

      {/* Các nút trang và dấu ... */}
      {pages.map((item, idx) => {
        if (typeof item === "number") {
          const isActive = currentPage === item;
          return (
            <button
              type="button"
              key={`page-${item}`}
              onClick={() => onPageChange(item)}
              aria-current={isActive ? "page" : undefined}
              className={`h-9 min-w-[36px] px-2 rounded-lg text-xs sm:text-sm font-semibold transition-all ${
                isActive
                  ? "bg-brand-600 text-white shadow-xs"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:border-slate-300"
              }`}
            >
              {item}
            </button>
          );
        }

        const isLeft = item === "left-ellipsis";
        const isDialogActive = showJumpDialog === (isLeft ? "prev" : "next");

        return (
          <div key={`ellipsis-${item}-${idx}`} className="relative inline-block">
            <button
              type="button"
              title="Nhấn để nhập số trang cần đến"
              onClick={() => {
                setShowJumpDialog(isDialogActive ? null : isLeft ? "prev" : "next");
                setJumpPage("");
              }}
              className="h-9 min-w-[36px] px-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 text-slate-500 hover:border-brand-500 hover:bg-brand-50 hover:text-brand-600 font-bold transition-all text-sm flex items-center justify-center"
            >
              …
            </button>

            {/* Popup nhập số trang nhảy đến */}
            {isDialogActive && (
              <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 z-20 w-48 rounded-xl border border-slate-200 bg-white p-3 shadow-xl animate-fade-up">
                <form onSubmit={handleJumpSubmit} className="flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-slate-700">
                      Đến trang (1 - {totalPages}):
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowJumpDialog(null)}
                      className="text-slate-400 hover:text-slate-600 text-xs"
                    >
                      ✕
                    </button>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={1}
                      max={totalPages}
                      autoFocus
                      placeholder="Số trang"
                      value={jumpPage}
                      onChange={(e) => setJumpPage(e.target.value)}
                      className="w-full rounded-md border border-slate-300 px-2.5 py-1 text-xs text-slate-900 focus:border-brand-500 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={
                        !jumpPage ||
                        parseInt(jumpPage, 10) < 1 ||
                        parseInt(jumpPage, 10) > totalPages
                      }
                      className="rounded-md bg-brand-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-40"
                    >
                      Đi
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        );
      })}

      {/* Nút Sau */}
      <button
        type="button"
        onClick={() => onPageChange(Math.min(currentPage + 1, totalPages))}
        disabled={currentPage === totalPages}
        className="btn btn-secondary !px-3 !py-1.5 text-xs sm:text-sm font-medium disabled:opacity-40 disabled:cursor-not-allowed"
      >
        Sau
      </button>
    </nav>
  );
}
