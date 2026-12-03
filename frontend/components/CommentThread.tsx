"use client";

/**
 * Luồng bình luận cho 1 bài viết cộng đồng:
 * - Hỗ trợ bình luận gốc & trả lời bình luận (nested thread).
 * - Hỗ trợ thích (like) bình luận với cập nhật tức thì (optimistic update).
 * - Xóa bình luận dành cho chính tác giả hoặc Admin.
 * - Chuẩn hóa thiết kế theo The Precision Field Guide.
 */

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { apiFetch, useAuth } from "../lib/auth";
import type { PostComment } from "../lib/types";
import { confirmModal, alertModal } from "./AppDialog";
import {
  IconComment,
  IconHeart,
  IconHeartFilled,
  IconReply,
  IconShield,
  IconTrash,
  IconX,
} from "./Icons";

export default function CommentThread({
  postId,
  count,
  compact = false,
  defaultOpen = false,
  scrollToCommentId,
}: {
  postId: string;
  count: number;
  /** true — dùng trong card nhỏ (chỉ đếm + panel tuyệt đối) */
  compact?: boolean;
  /** true — tự động mở sẵn luồng bình luận (dùng trong modal chi tiết bài viết) */
  defaultOpen?: boolean;
  /** ID bình luận cần scroll tới và highlight (từ thông báo) */
  scrollToCommentId?: string | null;
}) {
  const { user } = useAuth();
  const [open, setOpen] = useState(defaultOpen);
  const [items, setItems] = useState<PostComment[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [total, setTotal] = useState(count);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);

  // Trạng thái đang trả lời bình luận nào
  const [replyTarget, setReplyTarget] = useState<{
    id: string;
    authorName: string;
  } | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement>(null);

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

  // Tự động tải bình luận khi defaultOpen=true
  useEffect(() => {
    if (defaultOpen && items === null) {
      void loadComments();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [defaultOpen, postId]);

  // Auto-mở và scroll tới comment được chỉ định (từ thông báo)
  useEffect(() => {
    if (!scrollToCommentId) return;
    // Tự động mở danh sách bình luận
    setOpen(true);
    if (items === null) {
      void loadComments();
    }
    setHighlightedId(scrollToCommentId);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scrollToCommentId]);

  // Scroll tới comment highlight sau khi items đã load
  useEffect(() => {
    if (!highlightedId || !items) return;
    const el = document.getElementById(`comment-${highlightedId}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      // Xóa highlight sau 3 giây
      const timer = setTimeout(() => setHighlightedId(null), 3000);
      return () => clearTimeout(timer);
    }
  }, [highlightedId, items]);

  function toggle() {
    const next = !open;
    setOpen(next);
    if (next && items === null) void loadComments();
  }

  function handleStartReply(c: PostComment) {
    // Nếu reply vào một reply, gán parentId về root comment để giữ phẳng 1 cấp độ lồng nhau
    const parentId = c.parentId || c.id;
    setReplyTarget({ id: parentId, authorName: c.authorName });
    // Nếu reply vào reply, tiền tố @tên người đó
    if (c.parentId) {
      setText((prev) => (prev.startsWith(`@${c.authorName} `) ? prev : `@${c.authorName} ${prev}`));
    }
    setTimeout(() => {
      textareaRef.current?.focus();
    }, 50);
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
        {
          method: "POST",
          json: {
            content,
            parentId: replyTarget?.id ?? undefined,
          },
        },
      );
      setItems((prev) => [...(prev ?? []), res.data]);
      setTotal((t) => t + 1);
      setText("");
      setReplyTarget(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gửi bình luận thất bại");
    } finally {
      setSending(false);
    }
  }

  async function handleToggleLike(commentId: string) {
    if (!user) {
      await alertModal({
        title: "Yêu cầu đăng nhập",
        message: "Vui lòng đăng nhập để thích và tương tác với bình luận này.",
        type: "info",
        okText: "Đã hiểu",
      });
      return;
    }

    // Optimistic update
    setItems((prev) =>
      prev
        ? prev.map((c) => {
            if (c.id !== commentId) return c;
            const nextLiked = !c.likedByMe;
            const currentLikes = c.likes ?? 0;
            return {
              ...c,
              likedByMe: nextLiked,
              likes: nextLiked ? currentLikes + 1 : Math.max(0, currentLikes - 1),
            };
          })
        : prev,
    );

    try {
      const res = await apiFetch<{ data: { id: string; likes: number; likedByMe: boolean } }>(
        `/comments/${commentId}/like`,
        { method: "POST" },
      );
      setItems((prev) =>
        prev
          ? prev.map((c) =>
              c.id === commentId
                ? { ...c, likes: res.data.likes, likedByMe: res.data.likedByMe }
                : c,
            )
          : prev,
      );
    } catch (err) {
      // Revert if error
      void loadComments();
    }
  }

  async function handleDeleteComment(commentId: string) {
    const ok = await confirmModal({
      title: "Xác nhận xóa bình luận",
      message: "Bạn có chắc chắn muốn xóa bình luận này không? Các câu trả lời trực tiếp bên dưới cũng sẽ bị xóa.",
      type: "danger",
      confirmText: "Xóa bình luận",
      cancelText: "Hủy bỏ",
    });
    if (!ok) return;

    try {
      await apiFetch(`/posts/${postId}/comments/${commentId}`, { method: "DELETE" });
      setItems((prev) => {
        if (!prev) return prev;
        // Lọc bỏ bình luận này và mọi câu trả lời trực tiếp của nó
        const deletedIds = new Set([commentId]);
        prev.forEach((c) => {
          if (c.parentId === commentId) deletedIds.add(c.id);
        });
        const remaining = prev.filter((c) => !deletedIds.has(c.id));
        setTotal((t) => Math.max(0, t - deletedIds.size));
        return remaining;
      });
      if (replyTarget?.id === commentId) setReplyTarget(null);
    } catch (err) {
      await alertModal({
        title: "Xóa thất bại",
        message: err instanceof Error ? err.message : "Xóa bình luận thất bại — vui lòng thử lại sau.",
        type: "danger",
      });
    }
  }

  // Phân nhóm: Bình luận gốc (root) và các câu trả lời (replies)
  const { rootComments, repliesMap } = useMemo(() => {
    if (!items) return { rootComments: [], repliesMap: new Map<string, PostComment[]>() };
    const roots: PostComment[] = [];
    const map = new Map<string, PostComment[]>();

    for (const c of items) {
      if (!c.parentId) {
        roots.push(c);
      } else {
        const list = map.get(c.parentId) || [];
        list.push(c);
        map.set(c.parentId, list);
      }
    }

    return { rootComments: roots, repliesMap: map };
  }, [items]);

  return (
    <div className={compact ? "relative" : ""}>
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-label={`Xem ${total} bình luận`}
        className={`flex items-center gap-1.5 text-xs font-semibold transition-colors ${
          open ? "text-brand-600" : "text-slate-600 hover:text-slate-900"
        }`}
      >
        <IconComment size={14} />
        <span>{total}</span>
      </button>

      {open && (
        <div
          className={
            compact
              ? "absolute bottom-7 right-0 z-20 w-80 sm:w-96 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xl ring-1 ring-slate-900/5 animate-in fade-in zoom-in-95 duration-150"
              : "mt-3.5 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
          }
        >
          <div className="flex items-center justify-between pb-2 mb-2.5 border-b border-slate-100">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Bình luận ({total})
            </p>
            {items && items.length > 0 && (
              <span className="text-[11px] text-slate-400">
                {rootComments.length} chủ đề
              </span>
            )}
          </div>

          <div className="max-h-72 space-y-3 overflow-y-auto pr-1 text-slate-800">
            {loading ? (
              <p className="py-4 text-center text-xs text-slate-400">
                Đang tải bình luận…
              </p>
            ) : error && !items ? (
              <p className="py-2 text-xs text-rose-600 text-center">{error}</p>
            ) : rootComments.length > 0 ? (
              rootComments.map((c) => {
                const canDelete = Boolean(
                  user && (c.userId === user.id || user.role === "ADMIN"),
                );
                const replies = repliesMap.get(c.id) || [];

                return (
                  <div key={c.id} className="space-y-2">
                    {/* Bình luận gốc */}
                    <div
                      id={`comment-${c.id}`}
                      className={`group/cmt flex items-start justify-between gap-2 rounded-xl px-2 py-1 transition-colors duration-700 ${
                        highlightedId === c.id
                          ? "bg-amber-50 ring-1 ring-amber-300"
                          : ""
                      }`}
                    >
                      <div className="flex gap-2 min-w-0 flex-1">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-100 text-[11px] font-bold text-brand-700">
                          {c.authorName.slice(0, 1).toUpperCase()}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-baseline gap-2">
                            <span className="text-[12px] font-semibold text-slate-900">
                              {c.authorName}
                            </span>
                            <span className="text-[10px] text-slate-400">
                              {new Date(c.createdAt).toLocaleDateString("vi-VN", {
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </span>
                          </div>
                          <p className="break-words text-[12.5px] leading-snug text-slate-600 mt-0.5">
                            {c.content}
                          </p>

                          {/* Hành động dưới mỗi bình luận */}
                          <div className="flex items-center gap-3 mt-1.5 text-[11px] font-medium text-slate-500">
                            {/* Nút thích */}
                            <button
                              type="button"
                              onClick={() => handleToggleLike(c.id)}
                              className={`flex items-center gap-1 transition-colors ${
                                c.likedByMe
                                  ? "text-rose-600 font-semibold"
                                  : "hover:text-rose-600"
                              }`}
                              title={c.likedByMe ? "Bỏ thích" : "Thích bình luận"}
                            >
                              {c.likedByMe ? (
                                <IconHeartFilled size={12} className="text-rose-600" />
                              ) : (
                                <IconHeart size={12} />
                              )}
                              <span>{c.likes ?? 0}</span>
                            </button>

                            {/* Nút trả lời */}
                            {user && user.isEmailVerified && (
                              <button
                                type="button"
                                onClick={() => handleStartReply(c)}
                                className="flex items-center gap-1 hover:text-brand-600 transition-colors"
                              >
                                <IconReply size={12} />
                                <span>Trả lời</span>
                              </button>
                            )}

                            {/* Nút xóa */}
                            {canDelete && (
                              <button
                                type="button"
                                onClick={() => handleDeleteComment(c.id)}
                                className="opacity-0 group-hover/cmt:opacity-100 p-0.5 text-slate-400 hover:text-rose-600 transition-all ml-auto"
                                title="Xóa bình luận"
                              >
                                <IconTrash size={12} />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Danh sách câu trả lời con (nested replies) */}
                    {replies.length > 0 && (
                      <div className="ml-7 space-y-2 border-l-2 border-slate-100 pl-3 pt-1">
                        {replies.map((reply) => {
                          const canDeleteReply = Boolean(
                            user && (reply.userId === user.id || user.role === "ADMIN"),
                          );

                          return (
                            <div
                              key={reply.id}
                              className="group/reply flex items-start justify-between gap-2"
                            >
                              <div className="flex gap-2 min-w-0 flex-1">
                                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[10px] font-bold text-slate-600">
                                  {reply.authorName.slice(0, 1).toUpperCase()}
                                </span>
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-baseline gap-2">
                                    <span className="text-[11.5px] font-semibold text-slate-900">
                                      {reply.authorName}
                                    </span>
                                    <span className="text-[9.5px] text-slate-400">
                                      {new Date(reply.createdAt).toLocaleDateString(
                                        "vi-VN",
                                        { hour: "2-digit", minute: "2-digit" },
                                      )}
                                    </span>
                                  </div>
                                  <p className="break-words text-[12px] leading-snug text-slate-600 mt-0.5">
                                    {reply.content}
                                  </p>

                                  <div className="flex items-center gap-3 mt-1 text-[10.5px] font-medium text-slate-500">
                                    <button
                                      type="button"
                                      onClick={() => handleToggleLike(reply.id)}
                                      className={`flex items-center gap-1 transition-colors ${
                                        reply.likedByMe
                                          ? "text-rose-600 font-semibold"
                                          : "hover:text-rose-600"
                                      }`}
                                    >
                                      {reply.likedByMe ? (
                                        <IconHeartFilled size={11} className="text-rose-600" />
                                      ) : (
                                        <IconHeart size={11} />
                                      )}
                                      <span>{reply.likes ?? 0}</span>
                                    </button>

                                    {user && user.isEmailVerified && (
                                      <button
                                        type="button"
                                        onClick={() => handleStartReply(reply)}
                                        className="flex items-center gap-1 hover:text-brand-600 transition-colors"
                                      >
                                        <IconReply size={11} />
                                        <span>Trả lời</span>
                                      </button>
                                    )}

                                    {canDeleteReply && (
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteComment(reply.id)}
                                        className="opacity-0 group-hover/reply:opacity-100 p-0.5 text-slate-400 hover:text-rose-600 transition-all ml-auto"
                                        title="Xóa câu trả lời"
                                      >
                                        <IconTrash size={11} />
                                      </button>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })
            ) : (
              <p className="py-4 text-center text-xs text-slate-400">
                Chưa có bình luận nào. Hãy là người đầu tiên chia sẻ cảm nghĩ!
              </p>
            )}
          </div>

          {/* Form gửi bình luận / trả lời */}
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
                {/* Banner trả lời */}
                {replyTarget && (
                  <div className="mb-2 flex items-center justify-between rounded-md bg-brand-50 px-2.5 py-1 text-[11px] font-medium text-brand-700 border border-brand-200">
                    <span className="flex items-center gap-1 truncate">
                      <IconReply size={12} />
                      Đang trả lời{" "}
                      <strong className="font-bold">@{replyTarget.authorName}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setReplyTarget(null);
                        setText((prev) => prev.replace(/^@[^\s]+\s*/, ""));
                      }}
                      className="text-slate-400 hover:text-slate-700 p-0.5 rounded"
                      title="Hủy trả lời"
                    >
                      <IconX size={12} />
                    </button>
                  </div>
                )}

                <textarea
                  ref={textareaRef}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  rows={2}
                  placeholder={
                    replyTarget
                      ? `Viết phản hồi cho @${replyTarget.authorName}…`
                      : "Viết cảm nghĩ của bạn…"
                  }
                  className="w-full resize-none rounded-xl border border-slate-200 p-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-brand-500 focus:outline-hidden transition-colors"
                />
                <div className="mt-1.5 flex items-center justify-between">
                  <span className="text-[10px] text-slate-400">
                    Tối đa 500 ký tự
                  </span>
                  <button
                    type="submit"
                    disabled={sending || !text.trim()}
                    className="btn btn-primary !py-1 !px-3 text-xs"
                  >
                    {sending
                      ? "Đang gửi…"
                      : replyTarget
                        ? "Gửi câu trả lời"
                        : "Gửi bình luận"}
                  </button>
                </div>
              </form>
            )
          ) : (
            <div className="mt-3 border-t border-slate-100 pt-2.5 text-center text-xs text-slate-500">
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
