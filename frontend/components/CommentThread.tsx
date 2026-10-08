"use client";

/**
 * Luồng bình luận cho1 bài viết cộng đồng:
 * - Nút hiển thị số bình luận thật (bảng Comment) — thay bộ đếm giả cũ.
 * - Mở danh sách + form gửi (cần đăng nhập, POST /api/posts/:id/comments).
 */

import { useState } from "react";
import Link from "next/link";
import { apiFetch, useAuth } from "../lib/auth";
import type { PostComment } from "../lib/types";
import { IconComment, IconShield } from "./Icons";

export default function CommentThread({
  postId,
  count,
  compact = false,
}: {
  postId: string;
  count: number;
  /** true — dùng trong card nhỏ (chỉ đếm + panel tuyệt đối) */
  compact?: boolean;
}) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<PostComment[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [total, setTotal] = useState(count);

  async function loadComments() {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ data: PostComment[] }>(
        `/posts/${postId}/comments`,
      );
      setItems(res.data ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không tải được bình luận");
    } finally {
      setLoading(false);
    }
  }

  function toggle() {
    const next = !open;
    setOpen(next);
    if (next && items === null) void loadComments();
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const content = text.trim();
    if (!content) return;
    setSending(true);
    setError(null);
    try {
      const res = await apiFetch<{ data: PostComment }>(
        `/posts/${postId}/comments`,
        { method: "POST", json: { content } },
      );
      setItems((prev) => [...(prev ?? []), res.data]);
      setTotal((t) => t + 1);
      setText("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gửi bình luận thất bại");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className={compact ? "relative" : ""}>
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-label={`Xem ${total} bình luận`}
        className={`flex items-center gap-1 text-xs font-medium transition-colors ${
          open ? "text-brand-600" : "text-slate-400 hover:text-slate-700"
        }`}
      >
        <IconComment size={14} />
        {total}
      </button>

      {open && (
        <div
          className={
            compact
              ? "absolute bottom-7 right-0 z-20 w-72 rounded-xl border border-slate-200 bg-white p-3 shadow-lift"
              : "mt-3 rounded-xl border border-slate-200 bg-white p-3"
          }
        >
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            Bình luận ({total})
          </p>

          <div className="max-h-56 space-y-2.5 overflow-y-auto">
            {loading ? (
              <p className="py-3 text-center text-xs text-slate-400">
                Đang tải…
              </p>
            ) : error && !items ? (
              <p className="py-2 text-xs text-red-600">{error}</p>
            ) : items && items.length > 0 ? (
              items.map((c) => (
                <div key={c.id} className="flex gap-2">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-100 text-[10px] font-bold text-brand-700">
                    {c.authorName.slice(0, 1).toUpperCase()}
                  </span>
                  <div className="min-w-0">
                    <p className="text-[12px] font-semibold text-slate-800">
                      {c.authorName}
                    </p>
                    <p className="break-words text-[12.5px] leading-snug text-slate-600">
                      {c.content}
                    </p>
                  </div>
                </div>
              ))
            ) : (
              <p className="py-2 text-xs text-slate-400">
                Chưa có bình luận nào.
              </p>
            )}
          </div>

          {error && items && (
            <p className="mt-2 text-xs text-red-600">{error}</p>
          )}

          {user ? (
            <form onSubmit={handleSubmit} className="mt-3 flex gap-2">
              <input
                value={text}
                onChange={(e) => setText(e.target.value)}
                maxLength={500}
                placeholder="Viết bình luận…"
                aria-label="Nội dung bình luận"
                className="field !py-1.5 text-[13px]"
              />
              <button
                type="submit"
                disabled={sending || !text.trim()}
                className="btn btn-primary !px-3 !py-1.5 !text-[12.5px]"
              >
                {sending ? "…" : "Gửi"}
              </button>
            </form>
          ) : (
            <p className="mt-3 flex items-center gap-1.5 text-[12px] text-slate-500">
              <IconShield size={12} className="text-slate-400" />
              <Link
                href={`/login?next=${encodeURIComponent("/community")}`}
                className="font-semibold text-brand-600 hover:text-brand-700"
              >
                Đăng nhập
              </Link>
              để bình luận.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
