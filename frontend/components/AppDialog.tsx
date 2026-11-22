"use client";

import React, { useEffect, useState, useRef, useCallback } from "react";
import {
  IconAlert,
  IconCheck,
  IconInfo,
  IconTrash,
  IconX,
} from "./Icons";

export type DialogType = "danger" | "warning" | "info" | "success";

export interface ConfirmOptions {
  title?: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  type?: DialogType;
}

export interface AlertOptions {
  title?: string;
  message: string;
  okText?: string;
  type?: DialogType;
}

interface DialogState {
  id: string;
  isConfirm: boolean;
  title: string;
  message: string;
  confirmText: string;
  cancelText: string;
  type: DialogType;
  resolve: (value: boolean) => void;
}

let dialogHandler: ((state: DialogState | null) => void) | null = null;

/**
 * Hiển thị popup modal xác nhận ở giữa màn hình (thay thế window.confirm native).
 * Trả về Promise<boolean> (true nếu người dùng ấn xác nhận, false nếu hủy).
 */
export function confirmModal(options: ConfirmOptions | string): Promise<boolean> {
  const opts: ConfirmOptions =
    typeof options === "string" ? { message: options } : options;

  if (typeof window === "undefined" || !dialogHandler) {
    // Fallback nếu chạy ở môi trường không có dialog handler
    return Promise.resolve(
      typeof window !== "undefined" && typeof window.confirm === "function"
        ? window.confirm(opts.message)
        : true
    );
  }

  return new Promise<boolean>((resolve) => {
    dialogHandler?.({
      id: Math.random().toString(36).slice(2),
      isConfirm: true,
      title: opts.title || (opts.type === "danger" ? "Xác nhận hành động" : "Xác nhận"),
      message: opts.message,
      confirmText: opts.confirmText || (opts.type === "danger" ? "Xác nhận xóa" : "Đồng ý"),
      cancelText: opts.cancelText || "Hủy bỏ",
      type: opts.type || "warning",
      resolve,
    });
  });
}

/**
 * Hiển thị popup modal thông báo/cảnh báo ở giữa màn hình (thay thế window.alert native).
 * Trả về Promise<void> giải quyết khi người dùng ấn nút đóng/OK.
 */
export function alertModal(options: AlertOptions | string): Promise<void> {
  const opts: AlertOptions =
    typeof options === "string" ? { message: options } : options;

  if (typeof window === "undefined" || !dialogHandler) {
    if (typeof window !== "undefined" && typeof window.alert === "function") {
      window.alert(opts.message);
    }
    return Promise.resolve();
  }

  return new Promise<void>((resolve) => {
    dialogHandler?.({
      id: Math.random().toString(36).slice(2),
      isConfirm: false,
      title: opts.title || (opts.type === "danger" ? "Lỗi thao tác" : opts.type === "success" ? "Thành công" : "Thông báo"),
      message: opts.message,
      confirmText: opts.okText || "Đã hiểu",
      cancelText: "",
      type: opts.type || (opts.type === "danger" ? "danger" : "info"),
      resolve: () => resolve(),
    });
  });
}

/**
 * Component gốc nhận diện và render Popup Modal ở giữa màn hình toàn ứng dụng.
 * Được gắn tại Root Layout.
 */
export function AppDialogRoot() {
  const [current, setCurrent] = useState<DialogState | null>(null);
  const confirmBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    dialogHandler = (state) => setCurrent(state);
    return () => {
      dialogHandler = null;
    };
  }, []);

  const handleClose = useCallback(
    (confirmed: boolean) => {
      if (!current) return;
      const res = current.resolve;
      setCurrent(null);
      res(confirmed);
    },
    [current]
  );

  // Lắng nghe phím Enter / Escape
  useEffect(() => {
    if (!current) return;

    // Tự động focus vào nút xác nhận
    const t = setTimeout(() => {
      confirmBtnRef.current?.focus();
    }, 50);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        handleClose(false);
      } else if (e.key === "Enter" && !e.shiftKey) {
        // Chỉ nhận enter nếu không đang chọn nút khác
        if (document.activeElement?.tagName !== "BUTTON" || document.activeElement === confirmBtnRef.current) {
          e.preventDefault();
          handleClose(true);
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      clearTimeout(t);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [current, handleClose]);

  if (!current) return null;

  const { isConfirm, title, message, confirmText, cancelText, type } = current;

  // Cấu hình style icon & nút bấm theo type
  const iconConfig = {
    danger: {
      wrapClass: "bg-rose-50 text-rose-600 ring-8 ring-rose-50/60",
      icon: <IconTrash size={22} />,
      confirmBtn: "bg-rose-600 hover:bg-rose-700 text-white font-semibold shadow-xs ring-1 ring-rose-600/20",
    },
    warning: {
      wrapClass: "bg-amber-50 text-amber-600 ring-8 ring-amber-50/60",
      icon: <IconAlert size={22} />,
      confirmBtn: "bg-amber-600 hover:bg-amber-700 text-white font-semibold shadow-xs ring-1 ring-amber-600/20",
    },
    success: {
      wrapClass: "bg-emerald-50 text-emerald-600 ring-8 ring-emerald-50/60",
      icon: <IconCheck size={22} />,
      confirmBtn: "bg-emerald-600 hover:bg-emerald-700 text-white font-semibold shadow-xs ring-1 ring-emerald-600/20",
    },
    info: {
      wrapClass: "bg-indigo-50 text-indigo-600 ring-8 ring-indigo-50/60",
      icon: <IconInfo size={22} />,
      confirmBtn: "btn-primary",
    },
  }[type] || {
    wrapClass: "bg-indigo-50 text-indigo-600 ring-8 ring-indigo-50/60",
    icon: <IconInfo size={22} />,
    confirmBtn: "btn-primary",
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-xs select-none"
      onClick={() => handleClose(false)}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-fade-up relative w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl border border-slate-100"
      >
        {/* Nút X đóng góc trên */}
        <button
          type="button"
          onClick={() => handleClose(false)}
          className="absolute right-4 top-4 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors"
          aria-label="Đóng"
        >
          <IconX size={16} />
        </button>

        {/* Khối Header: Icon + Tiêu đề */}
        <div className="flex items-start gap-4">
          <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${iconConfig.wrapClass}`}>
            {iconConfig.icon}
          </div>
          <div className="min-w-0 flex-1 pt-0.5 pr-4">
            <h3 className="text-base sm:text-lg font-bold text-slate-900 leading-snug">
              {title}
            </h3>
            <p className="mt-2 text-xs sm:text-sm text-slate-600 whitespace-pre-line leading-relaxed">
              {message}
            </p>
          </div>
        </div>

        {/* Khối Buttons hành động */}
        <div className="mt-6 flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
          {isConfirm && (
            <button
              type="button"
              onClick={() => handleClose(false)}
              className="btn btn-secondary !py-2 !px-4 text-xs sm:text-sm font-semibold rounded-xl"
            >
              {cancelText}
            </button>
          )}
          <button
            ref={confirmBtnRef}
            type="button"
            onClick={() => handleClose(true)}
            className={`btn !py-2 !px-5 text-xs sm:text-sm font-semibold rounded-xl transition-all ${iconConfig.confirmBtn}`}
          >
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}
