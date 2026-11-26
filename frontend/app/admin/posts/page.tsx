"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import AdminTable, { type Column } from "../../../components/AdminTable";
import {
  IconComment,
  IconHeart,
  IconStar,
  IconStarFilled,
  IconTrash,
  IconEye,
  IconSearch,
  IconAlert,
  IconShield,
  IconX,
  IconCalendar,
  IconPin,
  IconWallet,
} from "../../../components/Icons";
import { apiFetch } from "../../../lib/auth";
import { formatVND, formatDateVN } from "../../../lib/format";
import { confirmModal } from "../../../components/AppDialog";
import { CITIES } from "../../../lib/mockPlaces";

export interface AdminPost {
  id: string;
  title: string;
  content: string;
  excerpt: string;
  city: string;
  days: number;
  budgetVnd: number;
  likes: number;
  comments: number;
  featured: boolean;
  tags: string[];
  images: string[];
  createdAt: string;
  author: {
    id: string;
    name: string;
    email: string;
  };
}

export interface AdminComment {
  id: string;
  content: string;
  parentId: string | null;
  createdAt: string;
  likes: number;
  repliesCount: number;
  author: {
    id: string;
    name: string;
    email: string;
  };
}

interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  pages: number;
}

export default function AdminPostsPage() {
  const [posts, setPosts] = useState<AdminPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Filters & Pagination
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedCity, setSelectedCity] = useState("");
  const [featuredFilter, setFeaturedFilter] = useState<string>("");
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    limit: 15,
    total: 0,
    pages: 1,
  });

  // Comments modal state
  const [activePost, setActivePost] = useState<AdminPost | null>(null);
  const [comments, setComments] = useState<AdminComment[]>([]);
  const [loadingComments, setLoadingComments] = useState(false);

  // Debounce search
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [search]);

  const flash = (text: string, type: "success" | "error" = "success") => {
    setNotice({ type, text });
    setTimeout(() => setNotice(null), 4000);
  };

  const loadPosts = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        params.set("page", String(page));
        params.set("limit", "15");
        if (debouncedSearch) params.set("search", debouncedSearch);
        if (selectedCity) params.set("city", selectedCity);
        if (featuredFilter) params.set("featured", featuredFilter);

        const res = await apiFetch<{ data: AdminPost[]; pagination: PaginationMeta }>(
          `/admin/posts?${params.toString()}`,
          { signal }
        );

        setPosts(res.data ?? []);
        if (res.pagination) {
          setPagination(res.pagination);
        }
        setLoadError(null);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setLoadError(err instanceof Error ? err.message : "Không tải được danh sách bài viết");
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [page, debouncedSearch, selectedCity, featuredFilter]
  );

  useEffect(() => {
    const ctrl = new AbortController();
    loadPosts(ctrl.signal);
    return () => ctrl.abort();
  }, [loadPosts]);

  // Toggle Featured
  const handleToggleFeature = async (p: AdminPost) => {
    try {
      const res = await apiFetch<{ data: { id: string; featured: boolean }; message: string }>(
        `/admin/posts/${p.id}/feature`,
        {
          method: "PATCH",
          json: { featured: !p.featured },
        }
      );
      setPosts((prev) =>
        prev.map((item) => (item.id === p.id ? { ...item, featured: res.data.featured } : item))
      );
      flash(res.message || "Đã cập nhật trạng thái nổi bật");
    } catch (err) {
      flash(err instanceof Error ? err.message : "Không thể cập nhật trạng thái nổi bật", "error");
    }
  };

  // Delete Post
  const handleDeletePost = async (p: AdminPost) => {
    const ok = await confirmModal({
      title: "Xác nhận xóa bài viết",
      message: `Bạn có chắc chắn muốn xóa bài viết "${p.title}" của ${p.author.name}? Tất cả bình luận liên quan cũng sẽ bị gỡ bỏ vĩnh viễn.`,
      type: "danger",
      confirmText: "Xóa vĩnh viễn",
      cancelText: "Hủy bỏ",
    });
    if (!ok) return;

    try {
      await apiFetch(`/admin/posts/${p.id}`, { method: "DELETE" });
      setPosts((prev) => prev.filter((item) => item.id !== p.id));
      setPagination((prev) => ({ ...prev, total: Math.max(0, prev.total - 1) }));
      flash(`Đã xóa bài viết "${p.title}"`);
    } catch (err) {
      flash(err instanceof Error ? err.message : "Xóa bài viết thất bại", "error");
    }
  };

  // Open Comments Modal
  const handleOpenComments = async (p: AdminPost) => {
    setActivePost(p);
    setLoadingComments(true);
    try {
      const res = await apiFetch<{ data: AdminComment[] }>(`/admin/posts/${p.id}/comments`);
      setComments(res.data ?? []);
    } catch (err) {
      flash(err instanceof Error ? err.message : "Không thể tải danh sách bình luận", "error");
    } finally {
      setLoadingComments(false);
    }
  };

  // Delete Comment (Cascade xóa phản hồi con và cập nhật chính xác bộ đếm)
  const handleDeleteComment = async (commentId: string) => {
    const target = comments.find((c) => c.id === commentId);
    if (!target) return;

    // Tìm tất cả bình luận con (phản hồi) sẽ bị xóa theo cascade
    const getDescendants = (rootId: string): string[] => {
      const direct = comments.filter((c) => c.parentId === rootId).map((c) => c.id);
      return direct.concat(direct.flatMap((id) => getDescendants(id)));
    };
    const descendantIds = getDescendants(commentId);
    const hasReplies = descendantIds.length > 0;

    const ok = await confirmModal({
      title: "Xóa bình luận vi phạm",
      message: hasReplies
        ? `Bình luận này có ${descendantIds.length} câu phản hồi liên quan. Khi xóa bình luận cha, hệ thống sẽ đồng thời xóa toàn bộ các phản hồi này. Bạn có chắc chắn muốn xóa?`
        : "Bạn có chắc chắn muốn xóa bình luận này khỏi hệ thống?",
      type: "danger",
      confirmText: "Xóa bình luận",
      cancelText: "Hủy",
    });
    if (!ok) return;

    try {
      const res = await apiFetch<{
        message?: string;
        deletedIds?: string[];
        deletedCount?: number;
      }>(`/admin/comments/${commentId}`, { method: "DELETE" });

      const allDeletedIds = new Set(
        res.deletedIds && res.deletedIds.length > 0
          ? res.deletedIds
          : [commentId, ...descendantIds]
      );
      const deleteCount = allDeletedIds.size;

      // Cập nhật danh sách bình luận trên giao diện: gỡ bình luận cha và tất cả phản hồi con
      setComments((prev) =>
        prev
          .filter((c) => !allDeletedIds.has(c.id))
          .map((c) =>
            // Nếu xóa bình luận con, giảm số repliesCount của bình luận cha
            c.id === target.parentId
              ? { ...c, repliesCount: Math.max(0, c.repliesCount - 1) }
              : c
          )
      );

      // Cập nhật bộ đếm bình luận của bài viết trong danh sách bảng và modal
      setPosts((prev) =>
        prev.map((p) =>
          p.id === activePost?.id ? { ...p, comments: Math.max(0, p.comments - deleteCount) } : p
        )
      );
      setActivePost((prev) =>
        prev ? { ...prev, comments: Math.max(0, prev.comments - deleteCount) } : null
      );

      flash(
        res.message ||
          (hasReplies
            ? `Đã gỡ bình luận và ${descendantIds.length} phản hồi liên quan`
            : "Đã gỡ bình luận thành công")
      );
    } catch (err) {
      flash(err instanceof Error ? err.message : "Xóa bình luận thất bại", "error");
    }
  };

  const columns: Column<AdminPost>[] = [
    {
      key: "title",
      header: "Bài viết",
      sortValue: (r) => r.title,
      render: (r) => (
        <div className="max-w-md py-1">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-900 line-clamp-1">{r.title}</span>
            {r.featured && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10.5px] font-semibold text-amber-700 border border-amber-200">
                <IconStarFilled size={10} className="text-amber-500" />
                Nổi bật
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-slate-500 line-clamp-2">{r.excerpt}</p>
          {r.tags && r.tags.length > 0 && (
            <div className="mt-1.5 flex flex-wrap gap-1">
              {r.tags.slice(0, 3).map((tag, i) => (
                <span
                  key={i}
                  className="rounded bg-slate-100 px-1.5 py-0.5 text-[10.5px] text-slate-600"
                >
                  #{tag}
                </span>
              ))}
              {r.tags.length > 3 && (
                <span className="text-[10px] text-slate-400">+{r.tags.length - 3}</span>
              )}
            </div>
          )}
        </div>
      ),
    },
    {
      key: "author",
      header: "Tác giả",
      sortValue: (r) => r.author.name,
      render: (r) => (
        <div className="text-xs">
          <p className="font-medium text-slate-900">{r.author.name}</p>
          <p className="text-slate-400 font-mono text-[11px]">{r.author.email}</p>
        </div>
      ),
    },
    {
      key: "city",
      header: "Điểm đến & Chi phí",
      sortValue: (r) => r.city,
      render: (r) => (
        <div className="text-xs text-slate-600 space-y-0.5">
          <p className="font-medium text-slate-800 flex items-center gap-1">
            <IconPin size={11} className="text-brand-500" />
            {r.city || "Toàn quốc"} • {r.days} ngày
          </p>
          <p className="text-slate-500 flex items-center gap-1">
            <IconWallet size={11} className="text-slate-400" />
            {r.budgetVnd ? formatVND(r.budgetVnd) : "Tự do"}
          </p>
        </div>
      ),
    },
    {
      key: "stats",
      header: "Tương tác",
      sortValue: (r) => r.likes + r.comments,
      render: (r) => (
        <div className="flex items-center gap-3 text-xs">
          <span className="flex items-center gap-1 font-medium text-rose-600" title="Lượt thích">
            <IconHeart size={13} />
            {r.likes}
          </span>
          <button
            type="button"
            onClick={() => handleOpenComments(r)}
            className="flex items-center gap-1 font-medium text-blue-600 hover:text-blue-800 transition-colors"
            title="Xem và quản lý bình luận"
          >
            <IconComment size={13} />
            {r.comments}
          </button>
        </div>
      ),
    },
    {
      key: "createdAt",
      header: "Ngày đăng",
      sortValue: (r) => r.createdAt,
      render: (r) => (
        <span className="text-xs text-slate-500 tabular-nums">
          {formatDateVN(r.createdAt)}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Thao tác",
      align: "right",
      render: (r) => (
        <div className="flex items-center justify-end gap-1.5">
          {/* Nút bật/tắt nổi bật */}
          <button
            type="button"
            onClick={() => handleToggleFeature(r)}
            className={`rounded-lg p-1.5 transition-colors ${
              r.featured
                ? "bg-amber-100 text-amber-700 hover:bg-amber-200"
                : "text-slate-400 hover:bg-slate-100 hover:text-amber-600"
            }`}
            title={r.featured ? "Hủy ghim nổi bật" : "Ghim bài viết nổi bật"}
          >
            {r.featured ? <IconStarFilled size={15} /> : <IconStar size={15} />}
          </button>

          {/* Xem trên trang cộng đồng */}
          <Link
            href="/community"
            target="_blank"
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-brand-600"
            title="Xem trên trang Cộng đồng"
          >
            <IconEye size={15} />
          </Link>

          {/* Quản lý bình luận */}
          <button
            type="button"
            onClick={() => handleOpenComments(r)}
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-blue-600"
            title="Quản lý bình luận"
          >
            <IconComment size={15} />
          </button>

          {/* Xóa bài viết */}
          <button
            type="button"
            onClick={() => handleDeletePost(r)}
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
            title="Xóa bài viết vi phạm"
          >
            <IconTrash size={15} />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Thông báo Flash Notice */}
      {notice && (
        <div
          className={`flex items-center justify-between rounded-xl border px-4 py-3 text-sm shadow-sm transition-all ${
            notice.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          <div className="flex items-center gap-2">
            <IconShield size={16} />
            <span className="font-medium">{notice.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-slate-400 hover:text-slate-600"
          >
            <IconX size={14} />
          </button>
        </div>
      )}

      {/* Header trang */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="eyebrow text-brand-600">Quản lý nội dung</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            Bài viết cộng đồng
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Giám sát bài chia sẻ trải nghiệm, ghim bài viết nổi bật và gỡ bỏ nội dung/bình luận vi phạm.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link href="/community" target="_blank" className="btn btn-secondary text-xs">
            <IconEye size={14} />
            Mở trang Cộng đồng
          </Link>
        </div>
      </div>

      {/* Bộ lọc và Tìm kiếm */}
      <div className="card p-4 space-y-3">
        <div className="grid gap-3 sm:grid-cols-12">
          {/* Ô tìm kiếm */}
          <div className="relative sm:col-span-6">
            <IconSearch
              size={15}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm theo tiêu đề, nội dung, tên tác giả, email..."
              className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-4 text-sm text-slate-800 placeholder-slate-400 transition-colors focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <IconX size={14} />
              </button>
            )}
          </div>

          {/* Lọc theo thành phố */}
          <div className="sm:col-span-3">
            <select
              value={selectedCity}
              onChange={(e) => {
                setSelectedCity(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 transition-colors focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            >
              <option value="">Tất cả thành phố</option>
              {CITIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          {/* Lọc theo trạng thái nổi bật */}
          <div className="sm:col-span-3">
            <select
              value={featuredFilter}
              onChange={(e) => {
                setFeaturedFilter(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 transition-colors focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            >
              <option value="">Tất cả trạng thái</option>
              <option value="true">Chỉ bài nổi bật ⭐</option>
              <option value="false">Bài viết thường</option>
            </select>
          </div>
        </div>

        {/* Thông tin số lượng kết quả */}
        <div className="flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs text-slate-500">
          <span>
            Tìm thấy <strong className="font-semibold text-slate-700">{pagination.total}</strong> bài viết
            {(debouncedSearch || selectedCity || featuredFilter) && " (đang áp dụng bộ lọc)"}
          </span>
          {(debouncedSearch || selectedCity || featuredFilter) && (
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setSelectedCity("");
                setFeaturedFilter("");
                setPage(1);
              }}
              className="text-brand-600 hover:underline"
            >
              Xóa bộ lọc
            </button>
          )}
        </div>
      </div>

      {/* Lỗi tải */}
      {loadError && (
        <div className="card flex items-center gap-2 border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          <IconAlert size={16} />
          {loadError}
        </div>
      )}

      {/* Bảng bài viết */}
      <AdminTable
        rows={posts}
        columns={columns}
        rowKey={(r) => r.id}
        loading={loading}
        emptyMessage="Không tìm thấy bài viết cộng đồng nào phù hợp."
      />

      {/* Phân trang Server-side */}
      {pagination.pages > 1 && (
        <div className="flex items-center justify-between border-t border-slate-200/70 pt-4 text-sm">
          <span className="text-xs text-slate-500">
            Trang <strong className="font-semibold text-slate-800">{pagination.page}</strong> /{" "}
            {pagination.pages} (Tổng {pagination.total} bài)
          </span>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={pagination.page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="btn btn-secondary px-3 py-1.5 text-xs disabled:opacity-40"
            >
              ← Trang trước
            </button>
            <button
              type="button"
              disabled={pagination.page >= pagination.pages || loading}
              onClick={() => setPage((p) => p + 1)}
              className="btn btn-secondary px-3 py-1.5 text-xs disabled:opacity-40"
            >
              Trang sau →
            </button>
          </div>
        </div>
      )}

      {/* Modal Quản lý Bình luận của Bài viết */}
      {activePost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm animate-fade-in">
          <div className="card w-full max-w-2xl overflow-hidden shadow-2xl">
            {/* Header Modal */}
            <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-5 py-4">
              <div>
                <h3 className="font-semibold text-slate-900 line-clamp-1">
                  Bình luận: {activePost.title}
                </h3>
                <p className="text-xs text-slate-500">
                  Tác giả bài viết: {activePost.author.name} ({activePost.author.email})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActivePost(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-600 transition-colors"
              >
                <IconX size={18} />
              </button>
            </div>

            {/* Danh sách bình luận */}
            <div className="max-h-[60vh] overflow-y-auto p-5 space-y-3">
              {loadingComments ? (
                <div className="py-10 text-center text-sm text-slate-500">
                  Đang tải bình luận...
                </div>
              ) : comments.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-400">
                  Bài viết này chưa có bình luận nào.
                </div>
              ) : (
                comments.map((c) => (
                  <div
                    key={c.id}
                    className={`flex items-start justify-between gap-3 rounded-xl border p-3.5 transition-colors ${
                      c.parentId
                        ? "ml-6 border-brand-200/80 border-l-4 border-l-brand-500 bg-brand-50/30"
                        : "border-slate-200/80 bg-slate-50/50 hover:bg-slate-50"
                    }`}
                  >
                    <div className="space-y-1 text-xs">
                      <div className="flex items-center gap-2">
                        <strong className="font-medium text-slate-800">{c.author.name}</strong>
                        <span className="text-[11px] text-slate-400 font-mono">({c.author.email})</span>
                        <span className="text-[11px] text-slate-400">• {formatDateVN(c.createdAt)}</span>
                        {c.parentId ? (
                          <span className="rounded bg-brand-100/70 px-1.5 py-0.5 text-[10px] font-medium text-brand-700 border border-brand-200">
                            ↳ Phản hồi
                          </span>
                        ) : c.repliesCount > 0 ? (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 border border-slate-200">
                            {c.repliesCount} câu trả lời
                          </span>
                        ) : null}
                      </div>
                      <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                        {c.content}
                      </p>
                      {c.likes > 0 && (
                        <p className="text-[11px] text-rose-600 font-medium flex items-center gap-1">
                          <IconHeart size={10} /> {c.likes} lượt thích
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleDeleteComment(c.id)}
                      className="shrink-0 rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition-colors"
                      title={c.parentId ? "Xóa phản hồi này" : "Xóa bình luận này (và các phản hồi con)"}
                    >
                      <IconTrash size={14} />
                    </button>
                  </div>
                ))
              )}
            </div>

            {/* Footer Modal */}
            <div className="flex items-center justify-end border-t border-slate-100 bg-slate-50/50 px-5 py-3">
              <button
                type="button"
                onClick={() => setActivePost(null)}
                className="btn btn-secondary text-xs"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
