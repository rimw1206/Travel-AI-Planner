"use client";

/**
 * Luồng bình luận cho 1 bài viết cộng đồng:
 * - Nút hiển thị số bình luận thật (bảng Comment) — thay bộ đếm giả cũ.
 * - Mở danh sách + form gửi (cần đăng nhập, POST /api/posts/:id/comments).
 * - Chuẩn hóa thiết kế theo The Precision Field Guide.
 */

import { useState } from "react";
import Link from "next/link";
import { apiFetch, useAuth } from "../lib/auth";
import type { PostComment } from "../lib/types";
import { IconComment, IconShield, IconHeart } from "./Icons";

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

  async function toggleCommentLike(commentId: string) {
    if (!user) {
      alert("Vui lòng đăng nhập để thích bình luận!");
      return;
    }
    const target = items?.find((c) => c.id === commentId);
    if (!target) return;

    const willLike = !target.likedByMe;
    const newLikes = willLike ? target.likes + 1 : Math.max(0, target.likes - 1);

    // Optimistic update
    setItems((cur) =>
      cur
        ? cur.map((c) =>
            c.id === commentId
              ? { ...c, likes: newLikes, likedByMe: willLike }
              : c,
          )
        : null,
    );

    try {
      const res = await apiFetch<{
        data: { id: string; likes: number; likedByMe: boolean };
      }>(`/comments/${commentId}/like`, { method: "POST" });

      if (res?.data) {
        setItems((cur) =>
          cur
            ? cur.map((c) =>
                c.id === commentId
                  ? {
                      ...c,
                      likes: res.data.likes,
                      likedByMe: res.data.likedByMe,
                    }
                  : c,
              )
            : null,
        );
      }
    } catch {
      // Rollback nếu có lỗi
      setItems((cur) =>
        cur
          ? cur.map((c) =>
              c.id === commentId
                ? { ...c, likes: target.likes, likedByMe: target.likedByMe }
                : c,
            )
          : null,
      );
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
      setItems((prev) => [...(prev ?? []), { ...res.data, likes: res.data.likes ?? 0, likedByMe: false }]);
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
        className={`flex items-center gap-1 text-xs font-semibold transition-colors ${
          open ? "text-brand-600" : "text-slate-600 hover:text-slate-900"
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
          <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Bình luận ({total})
          </p>

          <div className="max-h-56 space-y-2.5 overflow-y-auto">
            {loading ? (
              <p className="py-3 text-center text-xs text-slate-500">
                Đang tải…
              </p>
            ) : error && !items ? (
              <p className="py-2 text-xs text-red-600">{error}</p>
            ) : items && items.length > 0 ? (
              items.map((c) => (
                <div key={c.id} className="flex gap-2">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-100 text-[11px] font-bold text-brand-700">
                    {c.authorName.slice(0, 1).toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <p className="text-[12px] font-semibold text-slate-800">
                        {c.authorName}
                      </p>
                      <button
                        type="button"
                        onClick={() => toggleCommentLike(c.id)}
                        className={`flex items-center gap-1 text-[11px] font-medium transition-colors ${
                          c.likedByMe
                            ? "text-rose-600"
                            : "text-slate-400 hover:text-slate-600"
                        }`}
                        title={c.likedByMe ? "Bỏ thích bình luận" : "Thích bình luận"}
                      >
                        <IconHeart size={11} className={c.likedByMe ? "fill-current" : ""} />
                        <span>{c.likes > 0 ? c.likes : ""}</span>
                      </button>
                    </div>
                    <p className="break-words text-[12.5px] leading-snug text-slate-600">
                      {c.content}
                    </p>
                  </div>
                </div>
              ))
            ) : (
              <p className="py-2 text-xs text-slate-500">
                Chưa có bình luận nào.
              </p>
            )}
          </div>

          {/* Form gửi bình luận */}
          {user ? (
            !user.isEmailVerified ? (
              <div className="mt-3 border-t border-slate-100 pt-2.5 rounded-lg bg-amber-50 p-2.5 text-center text-xs text-amber-900 border border-amber-200">
                <p className="font-semibold flex items-center justify-center gap-1">
                  <IconShield size={13} className="text-amber-600" /> Cần xác thực email
                </p>
                <p className="mt-1 text-[11px] text-amber-700">
                  Bạn cần xác thực email để tham gia bình luận.
                </p>
                <Link
                  href="/profile"
                  className="mt-1.5 inline-block text-[11px] font-bold text-brand-600 hover:underline"
                >
                  Xác thực ngay tại Hồ sơ →
                </Link>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="mt-3 border-t border-slate-100 pt-2.5">
                <textarea
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  rows={2}
                  placeholder="Viết cảm nghĩ của bạn…"
                  className="w-full resize-none rounded-lg border border-slate-200 p-2 text-xs text-slate-800 placeholder:text-slate-500 focus:border-brand-500 focus:outline-hidden"
                />
                <div className="mt-1.5 flex justify-end">
                  <button
                    type="submit"
                    disabled={sending || !text.trim()}
                    className="btn btn-primary !py-1 !px-2.5 text-xs"
                  >
                    {sending ? "Đang gửi…" : "Gửi bình luận"}
                  </button>
                </div>
              </form>
            )
          ) : (
            <div className="mt-3 border-t border-slate-100 pt-2 text-center text-xs text-slate-500">
              <Link href="/login" className="font-semibold text-brand-600 hover:underline">
                Đăng nhập
              </Link>{" "}
              để tham gia bình luận
            </div>
          )}
        </div>
      )}
    </div>
  );
}
