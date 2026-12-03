"use client";

import { useEffect, useMemo, useRef, useState, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import SiteHeader from "../../components/SiteHeader";
import CommentThread from "../../components/CommentThread";
import { apiFetch, useAuth } from "../../lib/auth";
import { confirmModal, alertModal } from "../../components/AppDialog";
import {
  IconHeart,
  IconComment,
  IconTrend,
  IconPin,
  IconCalendar,
  IconWallet,
  IconSparkles,
  IconStarFilled,
  IconBook,
  IconSearch,
  IconCamera,
  IconImage,
  IconUpload,
  IconX,
  IconChevronDown,
  IconUser,
  IconPlus,
  IconTrash,
} from "../../components/Icons";
import { formatVND } from "../../lib/format";
import type { CommunityPost, Place } from "../../lib/types";

type Tab = "all" | "featured" | string;
type SortOrder = "newest" | "likes" | "comments";

/** Bộ ảnh mẫu du lịch gợi ý sẵn để người dùng chọn nhanh khi đăng bài */
const PRESET_IMAGES = [
  {
    label: "Đà Lạt săn mây",
    url: "https://images.unsplash.com/photo-1528127269322-539801943592?w=1200&q=80",
  },
  {
    label: "Hội An đèn lồng",
    url: "https://images.unsplash.com/photo-1559592413-7cec4d0cae2b?w=1200&q=80",
  },
  {
    label: "Cầu Vàng Đà Nẵng",
    url: "https://images.unsplash.com/photo-1583417319070-4a69db38a482?w=1200&q=80",
  },
  {
    label: "Cố đô Huế",
    url: "https://images.unsplash.com/photo-1569154941061-e231b4725ef1?w=1200&q=80",
  },
  {
    label: "Phố cổ Hà Nội",
    url: "https://images.unsplash.com/photo-1509042239860-f550ce710b93?w=1200&q=80",
  },
  {
    label: "Biển Nha Trang",
    url: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=1200&q=80",
  },
  {
    label: "Sài Gòn hoàng hôn",
    url: "https://images.unsplash.com/photo-1583417658709-322197e97495?w=1200&q=80",
  },
  {
    label: "Ẩm thực đường phố",
    url: "https://images.unsplash.com/photo-1582878826629-29b7ad1cdc43?w=1200&q=80",
  },
];

/**
 * Trang Cộng đồng — bảng tin kinh nghiệm du lịch thực tế.
 * Hỗ trợ hiển thị và thêm hình ảnh, toolbar lọc/tìm kiếm/sắp xếp thông minh.
 */
function CommunityPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const [tab, setTab] = useState<Tab>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<SortOrder>("newest");
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const [topPlaces, setTopPlaces] = useState<Place[]>([]);
  const [selectedPost, setSelectedPost] = useState<CommunityPost | null>(null);
  const [selectedCommentId, setSelectedCommentId] = useState<string | null>(null);
  const [isComposerOpen, setIsComposerOpen] = useState(false);
  const composerRef = useRef<HTMLDivElement>(null);

  // Tải trang đầu tiên
  useEffect(() => {
    const ctrl = new AbortController();
    setLoading(true);
    setNextCursor(null);
    setHasMore(false);
    apiFetch<{ data: CommunityPost[]; meta?: { hasMore: boolean; nextCursor: string | null } }>(
      "/posts?limit=15",
      { signal: ctrl.signal },
    )
      .then((res) => {
        setPosts(res.data ?? []);
        setHasMore(res.meta?.hasMore ?? false);
        setNextCursor(res.meta?.nextCursor ?? null);
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setLoadError(
          err instanceof Error ? err.message : "Không tải được bảng tin",
        );
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setLoading(false);
      });
    return () => ctrl.abort();
  }, []);

  // Load thêm bài khi cuộn xuống cuối (Intersection Observer)
  useEffect(() => {
    if (!hasMore || loadingMore || !sentinelRef.current) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          loadMore();
        }
      },
      { threshold: 0.1 },
    );
    observer.observe(sentinelRef.current);
    return () => observer.disconnect();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasMore, loadingMore, nextCursor]);

  const loadMore = async () => {
    if (loadingMore || !hasMore || !nextCursor) return;
    setLoadingMore(true);
    try {
      const res = await apiFetch<{
        data: CommunityPost[];
        meta?: { hasMore: boolean; nextCursor: string | null };
      }>(`/posts?limit=15&cursor=${encodeURIComponent(nextCursor)}`);
      setPosts((prev) => {
        // Tránh trùng lặp
        const existingIds = new Set(prev.map((p) => p.id));
        const fresh = (res.data ?? []).filter((p) => !existingIds.has(p.id));
        return [...prev, ...fresh];
      });
      setHasMore(res.meta?.hasMore ?? false);
      setNextCursor(res.meta?.nextCursor ?? null);
    } catch {
      // im lặng nếu load thêm lỗi
    } finally {
      setLoadingMore(false);
    }
  };

  // Tự động mở chi tiết bài viết khi có query ?post= (từ thông báo hoặc liên kết trực tiếp)
  // Dùng searchParams để reactive khi URL thay đổi (kể cả cùng trang)
  useEffect(() => {
    if (posts.length === 0) return;
    const targetPostId = searchParams.get("post");
    const targetCommentId = searchParams.get("comment");
    if (targetPostId) {
      const match = posts.find((p) => p.id === targetPostId);
      if (match) {
        setSelectedCommentId(targetCommentId || null);
        // Reset selectedPost về null trước để React unmount modal → remount
        // → đảm bảo scroll/highlight comment được trigger lại dù cùng bài
        setSelectedPost(null);
        setTimeout(() => {
          setSelectedPost(match);
        }, 0);
      }
    }
  }, [searchParams, posts]);

  // Địa điểm nổi bật cho khối "Địa điểm được nhắc nhiều"
  useEffect(() => {
    const ctrl = new AbortController();
    apiFetch<{ data: Place[] }>("/destinations?sort=-rating&limit=4", {
      signal: ctrl.signal,
    })
      .then((res) => setTopPlaces(res.data ?? []))
      .catch(() => setTopPlaces([]));
    return () => ctrl.abort();
  }, []);

  const cities = useMemo(() => {
    const set = new Set<string>();
    posts.forEach((p) => {
      if (p.city && p.city.trim()) set.add(p.city.trim());
    });
    return Array.from(set);
  }, [posts]);

  // Lọc và tìm kiếm bài viết
  const filtered = useMemo(() => {
    let result = posts;

    // 1. Lọc theo Tab (Tất cả / Nổi bật / Thành phố)
    if (tab === "featured") {
      result = result.filter((p) => p.featured);
    } else if (tab !== "all") {
      result = result.filter((p) => p.city.toLowerCase() === tab.toLowerCase());
    }

    // 2. Lọc theo từ khóa tìm kiếm
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.city.toLowerCase().includes(q) ||
          p.excerpt.toLowerCase().includes(q) ||
          (p.content && p.content.toLowerCase().includes(q)) ||
          p.authorName.toLowerCase().includes(q) ||
          p.tags.some((t) => t.toLowerCase().includes(q)),
      );
    }

    // 3. Sắp xếp
    const copy = [...result];
    if (sortBy === "likes") {
      copy.sort((a, b) => b.likes - a.likes);
    } else if (sortBy === "comments") {
      copy.sort((a, b) => b.comments - a.comments);
    } else {
      // Mới nhất (newest)
      copy.sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
    }

    return copy;
  }, [posts, tab, searchQuery, sortBy]);

  /** Thích / Bỏ thích bài viết (toggle với optimistic update) */
  async function toggleLike(id: string) {
    if (!user) {
      router.push(`/login?next=${encodeURIComponent("/community")}`);
      return;
    }
    const post = posts.find((p) => p.id === id);
    if (!post) return;

    const willLike = !post.likedByMe;
    const newLikes = willLike ? post.likes + 1 : Math.max(0, post.likes - 1);

    // Optimistic update ngay lập tức
    setPosts((cur) =>
      cur.map((p) =>
        p.id === id ? { ...p, likes: newLikes, likedByMe: willLike } : p,
      ),
    );
    if (selectedPost && selectedPost.id === id) {
      setSelectedPost((prev) =>
        prev ? { ...prev, likes: newLikes, likedByMe: willLike } : null,
      );
    }

    try {
      const res = await apiFetch<{
        data: { id: string; likes: number; likedByMe: boolean };
      }>(`/posts/${id}/like`, { method: "POST" });

      if (res?.data) {
        setPosts((cur) =>
          cur.map((p) =>
            p.id === id
              ? { ...p, likes: res.data.likes, likedByMe: res.data.likedByMe }
              : p,
          ),
        );
        if (selectedPost && selectedPost.id === id) {
          setSelectedPost((prev) =>
            prev
              ? {
                  ...prev,
                  likes: res.data.likes,
                  likedByMe: res.data.likedByMe,
                }
              : null,
          );
        }
      }
    } catch {
      // Rollback về trạng thái cũ nếu server lỗi
      setPosts((cur) =>
        cur.map((p) =>
          p.id === id
            ? { ...p, likes: post.likes, likedByMe: post.likedByMe }
            : p,
        ),
      );
      if (selectedPost && selectedPost.id === id) {
        setSelectedPost((prev) =>
          prev
            ? {
                ...prev,
                likes: post.likes,
                likedByMe: post.likedByMe,
              }
            : null,
        );
      }
    }
  }

  /** Xóa bài viết (chỉ tác giả hoặc admin) */
  async function handleDeletePost(id: string) {
    const ok = await confirmModal({
      title: "Xác nhận xóa bài viết",
      message: "Bạn có chắc chắn muốn xóa bài viết này không? Toàn bộ bình luận và lượt thích liên quan sẽ bị xóa vĩnh viễn.",
      type: "danger",
      confirmText: "Xóa bài viết",
      cancelText: "Hủy bỏ",
    });
    if (!ok) return;

    try {
      await apiFetch(`/posts/${id}`, { method: "DELETE" });
      setPosts((prev) => prev.filter((p) => p.id !== id));
      if (selectedPost?.id === id) {
        setSelectedPost(null);
      }
    } catch (err) {
      await alertModal({
        title: "Xóa thất bại",
        message: err instanceof Error ? err.message : "Xóa bài viết thất bại — vui lòng thử lại sau.",
        type: "danger",
      });
    }
  }

  function handleOpenComposer() {
    setIsComposerOpen(true);
    setTimeout(() => {
      composerRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }, 100);
  }

  const totalLikes = posts.reduce((s, p) => s + p.likes, 0);
  const featured = posts.find((p) => p.featured);

  return (
    <div className="min-h-screen bg-slate-50/60 pb-16">
      <SiteHeader active="/community" />

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {/* ============================================================
            1. Header Banner & Tổng quan
            ============================================================ */}
        <div className="flex flex-col justify-between gap-5 border-b border-slate-200/80 pb-7 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700 ring-1 ring-brand-200/60">
                <IconBook size={13} />
                Cộng đồng xê dịch
              </span>
            </div>
            <h1 className="mt-2.5 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Kinh nghiệm du lịch từ người thật
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 sm:text-[15px]">
              Khám phá những chuyến đi đã trải nghiệm, chi tiết từng khoản chi
              phí và những bức ảnh sống ảo tuyệt đẹp làm nguồn cảm hứng cho bạn.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="card flex items-center gap-4 bg-white px-4 py-2.5 shadow-xs border border-slate-200">
              <Stat label="Bài viết" value={posts.length} />
              <span className="h-7 w-px bg-slate-200" />
              <Stat label="Lượt thích" value={totalLikes} />
            </div>

            <button
              type="button"
              onClick={handleOpenComposer}
              className="btn btn-primary shadow-sm"
            >
              <IconPlus size={16} />
              Đăng bài chia sẻ
            </button>
          </div>
        </div>

        {/* Thông báo lỗi nếu backend không kết nối được */}
        {loadError && (
          <p
            role="alert"
            className="mt-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 shadow-xs"
          >
            {loadError} — hãy kiểm tra backend (http://localhost:4000).
          </p>
        )}

        {/* ============================================================
            2. Khung soạn thảo đăng bài (Composer with Image Support)
            ============================================================ */}
        <div ref={composerRef}>
          <Composer
            open={isComposerOpen}
            setOpen={setIsComposerOpen}
            onCreated={(newPost) => {
              setPosts((prev) => [newPost, ...prev]);
              setIsComposerOpen(false);
            }}
          />
        </div>

        {/* ============================================================
            3. Bài viết nổi bật (Featured Hero Card)
            ============================================================ */}
        {featured && tab === "all" && !searchQuery && (
          <section className="mt-8" aria-label="Bài viết nổi bật">
            <article
              onClick={() => setSelectedPost(featured)}
              className="group card relative cursor-pointer overflow-hidden border-brand-200 bg-white transition-all hover:shadow-lg"
            >
              <div className="grid grid-cols-1 md:grid-cols-12">
                {/* Ảnh bìa nổi bật */}
                <div className="relative min-h-[220px] overflow-hidden md:col-span-5 md:min-h-[280px]">
                  {featured.images && featured.images.length > 0 ? (
                    <>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={featured.images[0]}
                        alt={featured.title}
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />
                    </>
                  ) : (
                    <div className="absolute inset-0 bg-gradient-to-br from-brand-700 via-brand-800 to-indigo-900" />
                  )}

                  <div className="absolute inset-0 flex flex-col justify-between p-5 text-white">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-white/25 px-2.5 py-1 text-xs font-bold text-white backdrop-blur-md shadow-xs">
                        <IconStarFilled size={12} className="text-amber-300" />
                        Nổi bật nhất
                      </span>
                      {featured.images && featured.images.length > 1 && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-black/40 px-2 py-0.5 text-[11px] font-medium text-white/90 backdrop-blur-sm">
                          <IconCamera size={11} />
                          {featured.images.length} ảnh
                        </span>
                      )}
                    </div>

                    <div>
                      <p className="text-3xl font-extrabold tabular-nums tracking-tight">
                        {featured.likes.toLocaleString("vi-VN")}
                      </p>
                      <p className="text-xs text-brand-100">lượt yêu thích</p>
                    </div>
                  </div>
                </div>

                {/* Nội dung chi tiết */}
                <div className="flex flex-col justify-between p-6 md:col-span-7">
                  <div>
                    <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1 rounded-md bg-brand-50 px-2 py-1 font-semibold text-brand-700">
                        <IconPin size={12} className="text-brand-600" />
                        {featured.city}
                      </span>
                      <span className="flex items-center gap-1 font-medium text-slate-600">
                        <IconCalendar size={12} className="text-slate-500" />
                        {featured.days} ngày
                      </span>
                      <span className="flex items-center gap-1 font-semibold text-brand-600">
                        <IconWallet size={12} />
                        {formatVND(featured.budgetVnd)}
                      </span>
                    </div>

                    <h2 className="mt-3 text-lg font-bold leading-snug tracking-tight text-slate-900 transition-colors group-hover:text-brand-600 sm:text-xl [text-wrap:balance]">
                      {featured.title}
                    </h2>
                    <p className="mt-2.5 line-clamp-3 text-sm leading-relaxed text-slate-600 max-w-prose [text-wrap:pretty]">
                      {featured.excerpt}
                    </p>

                    {featured.tags.length > 0 && (
                      <div className="mt-3.5 flex flex-wrap gap-1.5">
                        {featured.tags.map((t) => (
                          <span
                            key={t}
                            className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600"
                          >
                            #{t}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-brand-600 to-indigo-600 text-xs font-bold text-white shadow-xs">
                        {featured.authorName.slice(0, 1).toUpperCase()}
                      </span>
                      <div>
                        <p className="text-xs font-bold text-slate-800">
                          {featured.authorName}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {new Date(featured.createdAt).toLocaleDateString(
                            "vi-VN",
                          )}
                        </p>
                      </div>
                    </div>

                    <div
                      className="flex items-center gap-2.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => toggleLike(featured.id)}
                        aria-pressed={featured.likedByMe ?? false}
                        className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-all ${
                          featured.likedByMe
                            ? "border-rose-200 bg-rose-50 text-rose-600 shadow-xs"
                            : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50"
                        }`}
                      >
                        <IconHeart
                          size={14}
                          className={featured.likedByMe ? "fill-current" : ""}
                        />
                        {featured.likes}
                      </button>

                      <button
                        type="button"
                        onClick={() => setSelectedPost(featured)}
                        aria-label={`Xem bài viết và bình luận "${featured.title}"`}
                        className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 transition-all hover:border-slate-300 hover:bg-slate-50"
                      >
                        <IconComment size={14} />
                        {featured.comments}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </article>
          </section>
        )}

        {/* ============================================================
            4. Toolbar Chính Của Bảng Tin (Search / Filter / Sort Toolbar)
            ============================================================ */}
        <section
          className="mt-8 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs"
          aria-label="Thanh công cụ lọc bài viết"
        >
          {/* Hàng 1: Ô tìm kiếm + Bộ sắp xếp */}
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            {/* Search Input */}
            <div className="relative flex-1 max-w-md">
              <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-slate-500">
                <IconSearch size={16} />
              </span>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm bài viết, thành phố, tác giả, nhãn..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2 pl-9 pr-8 text-xs text-slate-800 placeholder-slate-500 transition-all focus:border-brand-500 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-brand-100"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute inset-y-0 right-0 flex items-center pr-2.5 text-slate-500 hover:text-slate-700"
                >
                  <IconX size={14} />
                </button>
              )}
            </div>

            {/* Sort Options */}
            <div className="flex items-center gap-1.5 self-end text-xs sm:self-auto">
              <span className="text-slate-500 font-medium mr-1 hidden sm:inline">
                Sắp xếp:
              </span>
              <button
                type="button"
                onClick={() => setSortBy("newest")}
                className={`rounded-lg px-2.5 py-1.5 font-medium transition-all ${
                  sortBy === "newest"
                    ? "bg-slate-900 text-white shadow-xs"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200/80"
                }`}
              >
                Mới nhất
              </button>
              <button
                type="button"
                onClick={() => setSortBy("likes")}
                className={`rounded-lg px-2.5 py-1.5 font-medium transition-all ${
                  sortBy === "likes"
                    ? "bg-slate-900 text-white shadow-xs"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200/80"
                }`}
              >
                Nhiều thích
              </button>
              <button
                type="button"
                onClick={() => setSortBy("comments")}
                className={`rounded-lg px-2.5 py-1.5 font-medium transition-all ${
                  sortBy === "comments"
                    ? "bg-slate-900 text-white shadow-xs"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200/80"
                }`}
              >
                Sôi nổi
              </button>
            </div>
          </div>

          {/* Hàng 2: Bộ lọc địa điểm / Tab Pills */}
          <div
            role="tablist"
            className="mt-3.5 flex items-center gap-1.5 overflow-x-auto border-t border-slate-100 pt-3 pb-1 scrollbar-slim"
          >
            {(
              [
                ["all", "Tất cả"],
                ["featured", "Nổi bật"],
                ...cities.map((c) => [c, c] as [string, string]),
              ] as Array<[Tab, string]>
            ).map(([key, label]) => {
              const isSelected = tab === key;
              return (
                <button
                  key={key}
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setTab(key)}
                  className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition-all ${
                    isSelected
                      ? "bg-brand-600 text-white shadow-xs ring-1 ring-brand-700/20"
                      : "bg-slate-100/80 text-slate-600 hover:bg-slate-200/70 hover:text-slate-900"
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </section>

        {/* ============================================================
            5. Danh sách bài viết (Cards Grid)
            ============================================================ */}
        {loading ? (
          <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div
                key={i}
                className="card h-72 animate-pulse rounded-2xl bg-slate-200/60 p-4"
              />
            ))}
          </div>
        ) : filtered.length > 0 ? (
          <>
            <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
              {filtered.map((post) => (
                <PostCard
                  key={post.id}
                  post={post}
                  canDelete={Boolean(user && (post.userId === user.id || user.role === "ADMIN"))}
                  onDelete={() => handleDeletePost(post.id)}
                  onLike={() => toggleLike(post.id)}
                  onClick={() => setSelectedPost(post)}
                />
              ))}
            </div>

            {/* Sentinel element — Intersection Observer kích hoạt load more */}
            <div ref={sentinelRef} className="mt-4 flex justify-center py-4">
              {loadingMore && (
                <div className="flex items-center gap-2 text-sm text-slate-500">
                  <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
                  </svg>
                  Đang tải thêm bài viết...
                </div>
              )}
              {!loadingMore && hasMore && (
                <button
                  type="button"
                  onClick={loadMore}
                  className="btn btn-secondary text-sm"
                >
                  Xem thêm bài viết
                </button>
              )}
              {!hasMore && posts.length > 15 && (
                <p className="text-xs text-slate-400">Đã hiển thị tất cả {posts.length} bài viết</p>
              )}
            </div>
          </>
        ) : (
          <div className="card mt-8 flex flex-col items-center gap-3 border-dashed px-6 py-16 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-slate-100 text-slate-500">
              <IconBook size={26} />
            </span>
            <h2 className="text-base font-bold text-slate-900">
              Không tìm thấy bài viết phù hợp
            </h2>
            <p className="max-w-sm text-xs text-slate-500">
              Thử xóa bớt từ khóa tìm kiếm hoặc chọn bộ lọc thành phố khác.
            </p>
            <div className="mt-2 flex gap-2">
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="btn btn-secondary !py-1.5 text-xs"
                >
                  Xóa tìm kiếm
                </button>
              )}
              <button
                type="button"
                onClick={() => setTab("all")}
                className="btn btn-primary !py-1.5 text-xs"
              >
                Xem tất cả bài viết
              </button>
            </div>
          </div>
        )}

        {/* ============================================================
            6. Gợi ý địa điểm phổ biến
            ============================================================ */}
        <section className="mt-14" aria-labelledby="popular-h">
          <div className="flex items-center justify-between gap-3 border-b border-slate-200 pb-3">
            <h2
              id="popular-h"
              className="flex items-center gap-2 text-base font-bold tracking-tight text-slate-900 sm:text-lg"
            >
              <span className="text-brand-600">
                <IconTrend size={18} />
              </span>
              Địa điểm du lịch được nhắc nhiều
            </h2>
            <Link
              href="/discover"
              className="text-xs font-semibold text-brand-600 hover:text-brand-700"
            >
              Khám phá tất cả →
            </Link>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
            {topPlaces.length === 0 && (
              <p className="col-span-full py-6 text-center text-xs text-slate-500">
                Đang tải dữ liệu địa điểm...
              </p>
            )}
            {topPlaces.map((p) => (
              <Link
                key={p.id}
                href={`/discover/${p.slug ?? p.id}`}
                className="card group p-4 transition-all hover:-translate-y-0.5 hover:shadow-lift"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600 shadow-2xs">
                    <IconStarFilled size={16} />
                  </span>
                  <span className="text-xs font-bold tabular-nums text-amber-700">
                    {(p.rating ?? 0).toFixed(1)}
                  </span>
                </div>
                <p className="mt-3 line-clamp-1 text-xs font-bold text-slate-900 transition-colors group-hover:text-brand-700">
                  {p.name}
                </p>
                <p className="mt-1 flex items-center gap-1 text-[11px] text-slate-500">
                  <IconPin size={11} />
                  {p.city}
                </p>
              </Link>
            ))}
          </div>
        </section>
      </main>

      {/* ============================================================
          7. Modal Xem Chi Tiết Bài Viết (Full Post Detail Modal)
          ============================================================ */}
      {selectedPost && (
        <PostDetailModal
          post={selectedPost}
          scrollToCommentId={selectedCommentId}
          canDelete={Boolean(user && (selectedPost.userId === user.id || user.role === "ADMIN"))}
          onDelete={() => handleDeletePost(selectedPost.id)}
          onClose={() => { setSelectedPost(null); setSelectedCommentId(null); }}
          onLike={() => toggleLike(selectedPost.id)}
        />
      )}
    </div>
  );
}

export default function CommunityPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin w-8 h-8 border-4 border-brand-500 border-t-transparent rounded-full" />
      </div>
    }>
      <CommunityPageInner />
    </Suspense>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <p className="text-base font-bold tabular-nums text-slate-900 sm:text-lg">
        {value.toLocaleString("vi-VN")}
      </p>
      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
        {label}
      </p>
    </div>
  );
}

/** Card bài viết đơn lẻ với ảnh đại diện và tương tác */
function PostCard({
  post,
  onLike,
  onClick,
  onDelete,
  canDelete,
}: {
  post: CommunityPost;
  onLike: () => void;
  onClick: () => void;
  onDelete?: () => void;
  canDelete?: boolean;
}) {
  const liked = post.likedByMe ?? false;
  const hasImages = Array.isArray(post.images) && post.images.length > 0;
  const firstImage = hasImages ? post.images![0] : null;

  return (
    <article
      onClick={onClick}
      className="group card flex flex-col cursor-pointer overflow-hidden transition-all duration-200 hover:-translate-y-1 hover:shadow-lg"
    >
      {/* Ảnh bài viết */}
      {hasImages ? (
        <div className="relative h-44 w-full overflow-hidden bg-slate-100">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={firstImage!}
            alt={post.title}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />

          {/* Tag thành phố trên ảnh & nút xóa */}
          <div className="absolute top-3 left-3 right-3 flex items-center justify-between">
            <span className="inline-flex items-center gap-1 rounded-full bg-white/90 px-2.5 py-0.5 text-[11px] font-bold text-slate-800 shadow-xs backdrop-blur-md">
              <IconPin size={10} className="text-brand-600" />
              {post.city}
            </span>
            {canDelete && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete?.();
                }}
                title="Xóa bài viết"
                className="flex h-7 w-7 items-center justify-center rounded-full bg-white/90 text-rose-600 shadow-xs backdrop-blur-md hover:bg-rose-50 hover:text-rose-700 transition-colors"
              >
                <IconTrash size={12} />
              </button>
            )}
          </div>

          {/* Số lượng ảnh nếu > 1 */}
          {post.images!.length > 1 && (
            <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-semibold text-white backdrop-blur-sm">
              <IconCamera size={11} />
              {post.images!.length} ảnh
            </span>
          )}
        </div>
      ) : (
        <div className="flex h-14 items-center justify-between border-b border-slate-100 bg-gradient-to-r from-brand-50 to-indigo-50/50 px-4">
          <span className="inline-flex items-center gap-1 rounded-full bg-white/90 px-2.5 py-0.5 text-[11px] font-bold text-brand-700 shadow-xs">
            <IconPin size={10} className="text-brand-600" />
            {post.city}
          </span>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-medium text-slate-500">
              {new Date(post.createdAt).toLocaleDateString("vi-VN")}
            </span>
            {canDelete && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete?.();
                }}
                title="Xóa bài viết"
                className="flex h-6 w-6 items-center justify-center rounded-full text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition-colors"
              >
                <IconTrash size={12} />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Thông tin bài viết */}
      <div className="flex flex-1 flex-col p-4">
        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
          <span className="flex items-center gap-1 font-medium text-slate-600">
            <IconCalendar size={11} className="text-slate-500" />
            {post.days} ngày
          </span>
          <span className="h-2.5 w-px bg-slate-200" />
          <span className="flex items-center gap-1 font-semibold text-brand-600">
            <IconWallet size={11} />
            {formatVND(post.budgetVnd)}
          </span>
        </div>

        <h3 className="mt-2.5 line-clamp-2 text-sm font-bold leading-snug text-slate-900 transition-colors group-hover:text-brand-600">
          {post.title}
        </h3>
        <p className="mt-1.5 line-clamp-3 flex-1 text-xs leading-relaxed text-slate-600">
          {post.excerpt}
        </p>

        {post.tags.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1">
            {post.tags.slice(0, 3).map((t) => (
              <span
                key={t}
                className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-700"
              >
                #{t}
              </span>
            ))}
            {post.tags.length > 3 && (
              <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">
                +{post.tags.length - 3}
              </span>
            )}
          </div>
        )}

        {/* Footer của card: Tác giả + Thích + Bình luận */}
        <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-100 text-[11px] font-bold text-brand-700">
              {post.authorName.slice(0, 1).toUpperCase()}
            </span>
            <span className="max-w-[100px] truncate text-xs font-semibold text-slate-700">
              {post.authorName}
            </span>
          </div>

          <div
            className="flex items-center gap-2"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={onLike}
              aria-pressed={liked}
              aria-label={`Thích bài "${post.title}"`}
              className={`flex items-center gap-1 rounded-full px-2 py-1 text-xs font-semibold transition-colors ${
                liked
                  ? "bg-rose-50 text-rose-600"
                  : "text-slate-500 hover:bg-slate-100 hover:text-slate-700"
              }`}
            >
              <IconHeart size={13} className={liked ? "fill-current" : ""} />
              {post.likes}
            </button>

            <button
              type="button"
              onClick={onClick}
              aria-label={`Mở bài viết và bình luận "${post.title}"`}
              className="flex items-center gap-1 rounded-full px-2 py-1 text-xs font-semibold text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700"
            >
              <IconComment size={13} />
              {post.comments}
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}

/**
 * Form đăng bài chia sẻ kinh nghiệm — cho phép đính kèm ảnh (upload, URL hoặc chọn preset)
 */
function Composer({
  open,
  setOpen,
  onCreated,
}: {
  open: boolean;
  setOpen: (v: boolean) => void;
  onCreated: (post: CommunityPost) => void;
}) {
  const { user } = useAuth();
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [city, setCity] = useState("");
  const [days, setDays] = useState(3);
  const [budgetVnd, setBudgetVnd] = useState(3_000_000);
  const [tags, setTags] = useState("");
  const [images, setImages] = useState<string[]>([]);
  const [imageUrlInput, setImageUrlInput] = useState("");
  const [showPresets, setShowPresets] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [uploadingImages, setUploadingImages] = useState(false);
  const [notice, setNotice] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  if (!user) {
    if (!open) return null;
    return (
      <div className="card mt-6 flex flex-wrap items-center justify-between gap-4 border-dashed border-brand-200 bg-brand-50/40 p-5">
        <div>
          <p className="text-sm font-bold text-slate-900">
            Bạn cần đăng nhập để đăng bài
          </p>
          <p className="mt-1 text-xs text-slate-600">
            Đăng nhập để chia sẻ kinh nghiệm, lịch trình và ảnh chụp chuyến đi
            của bạn với cộng đồng.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="btn btn-secondary !py-2 text-xs"
          >
            Đóng
          </button>
          <Link
            href="/login?next=/community"
            className="btn btn-primary !py-2 text-xs"
          >
            Đăng nhập ngay
          </Link>
        </div>
      </div>
    );
  }

  if (!open) return null;

  function handleAddImageUrl() {
    const url = imageUrlInput.trim();
    if (!url) return;
    if (images.length >= 8) {
      setNotice({ type: "error", text: "Tối đa 8 hình ảnh cho mỗi bài viết" });
      return;
    }
    setImages((prev) => [...prev, url]);
    setImageUrlInput("");
    setNotice(null);
  }

  function handleSelectPreset(url: string) {
    if (images.includes(url)) return;
    if (images.length >= 8) {
      setNotice({ type: "error", text: "Tối đa 8 hình ảnh cho mỗi bài viết" });
      return;
    }
    setImages((prev) => [...prev, url]);
    setNotice(null);
  }

  function handleRemoveImage(index: number) {
    setImages((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const available = 8 - images.length;
    if (available <= 0) {
      setNotice({ type: "error", text: "Tối đa 8 hình ảnh cho mỗi bài viết" });
      e.target.value = "";
      return;
    }

    const validFiles = Array.from(files)
      .filter((f) => f.type.startsWith("image/"))
      .slice(0, available);

    if (validFiles.length === 0) {
      setNotice({ type: "error", text: "Vui lòng chọn file hình ảnh (JPEG, PNG, WEBP...)" });
      e.target.value = "";
      return;
    }

    setUploadingImages(true);
    setNotice(null);

    try {
      const token = typeof window !== "undefined" ? localStorage.getItem("tap_token") : null;
      const formData = new FormData();
      validFiles.forEach((f) => formData.append("images", f));

      const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "/api";
      const res = await fetch(`${apiBase}/upload/images`, {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: formData,
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || `Upload thất bại (HTTP ${res.status})`);
      }

      const data = await res.json();
      const uploadedUrls: string[] = (data.data as Array<{ url: string }>).map((d) => d.url);
      setImages((prev) => [...prev, ...uploadedUrls].slice(0, 8));
      setNotice({ type: "success", text: `Đã tải lên ${uploadedUrls.length} ảnh thành công!` });
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Tải ảnh thất bại. Vui lòng thử lại.",
      });
    } finally {
      setUploadingImages(false);
      e.target.value = "";
    }
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitting(true);
    setNotice(null);
    try {
      const res = await apiFetch<{ data: CommunityPost }>("/posts", {
        method: "POST",
        json: {
          title: title.trim(),
          content: content.trim(),
          city: city.trim(),
          days,
          budgetVnd,
          tags: tags
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean),
          images,
        },
      });
      onCreated(res.data);
      setTitle("");
      setContent("");
      setCity("");
      setTags("");
      setImages([]);
      setOpen(false);
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Đăng bài thất bại",
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="card mt-6 space-y-4 rounded-2xl border-2 border-brand-200/90 bg-white p-5 shadow-sm transition-all"
    >
      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-100 text-brand-700">
            <IconCamera size={15} />
          </span>
          <p className="text-sm font-bold text-slate-900">
            Đăng bài chia sẻ kinh nghiệm & hình ảnh
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            setNotice(null);
          }}
          className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-600"
        >
          <IconX size={16} />
        </button>
      </div>

      <div>
        <label
          htmlFor="post-title"
          className="mb-1 block text-xs font-bold text-slate-700"
        >
          Tiêu đề bài viết <span className="text-rose-500">*</span>
        </label>
        <input
          id="post-title"
          name="title"
          required
          minLength={3}
          maxLength={140}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Ví dụ: 3 ngày 2 đêm ở Hội An chỉ với 2.5 triệu đồng"
          className="field text-xs sm:text-sm"
        />
      </div>

      <div>
        <label
          htmlFor="post-content"
          className="mb-1 block text-xs font-bold text-slate-700"
        >
          Nội dung chia sẻ <span className="text-rose-500">*</span>
        </label>
        <textarea
          id="post-content"
          name="content"
          required
          minLength={10}
          maxLength={5000}
          rows={4}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="Kể chi tiết về chuyến đi của bạn: phương tiện, quán ăn ngon, chỗ ở, các góc chụp ảnh đẹp..."
          className="field !h-auto resize-y text-xs sm:text-sm"
        />
      </div>

      {/* Phần đính kèm hình ảnh */}
      <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
              <IconImage size={15} className="text-brand-600" />
              Hình ảnh chuyến đi ({images.length}/8)
            </p>
            <p className="text-[11px] text-slate-500">
              Thêm URL ảnh, tải file từ máy hoặc chọn ảnh mẫu gợi ý
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowPresets((prev) => !prev)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50"
            >
              <IconSparkles size={12} className="text-amber-500" />
              Chọn ảnh mẫu
            </button>
            <label className={`inline-flex items-center gap-1 cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
              uploadingImages
                ? "border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed"
                : "border-brand-200 bg-brand-50 text-brand-700 hover:bg-brand-100"
            }`}>
              {uploadingImages ? (
                <>
                  <svg className="h-3 w-3 animate-spin" viewBox="0 0 24 24" fill="none">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                  </svg>
                  Đang tải...
                </>
              ) : (
                <>
                  <IconUpload size={12} />
                  Tải ảnh lên
                </>
              )}
              <input
                type="file"
                multiple
                accept="image/*"
                disabled={uploadingImages}
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>
          </div>
        </div>

        {/* Ô nhập link URL ảnh */}
        <div className="mt-3 flex gap-2">
          <input
            type="url"
            value={imageUrlInput}
            onChange={(e) => setImageUrlInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleAddImageUrl();
              }
            }}
            placeholder="Dán URL hình ảnh (vd: https://images.unsplash.com/...)"
            className="field flex-1 text-xs"
          />
          <button
            type="button"
            onClick={handleAddImageUrl}
            className="btn btn-secondary !py-1.5 !px-3 text-xs"
          >
            Thêm ảnh
          </button>
        </div>

        {/* Bảng chọn ảnh mẫu có sẵn */}
        {showPresets && (
          <div className="mt-3 rounded-xl border border-slate-200 bg-white p-3 shadow-xs">
            <p className="mb-2 text-[11px] font-semibold text-slate-500">
              Nhấn vào ảnh để thêm nhanh vào bài viết:
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {PRESET_IMAGES.map((preset) => (
                <button
                  type="button"
                  key={preset.url}
                  onClick={() => handleSelectPreset(preset.url)}
                  className="group relative h-16 overflow-hidden rounded-lg border border-slate-200 text-left transition-all hover:ring-2 hover:ring-brand-500"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={preset.url}
                    alt={preset.label}
                    className="h-full w-full object-cover group-hover:scale-105 transition-transform"
                  />
                  <div className="absolute inset-0 bg-black/40 flex items-end p-1.5">
                    <span className="text-[11px] font-bold text-white drop-shadow">
                      {preset.label}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Danh sách ảnh đã chọn */}
        {images.length > 0 && (
          <div className="mt-3.5 grid grid-cols-3 gap-2.5 sm:grid-cols-6">
            {images.map((imgUrl, idx) => (
              <div
                key={idx}
                className="group relative h-20 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 shadow-2xs"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={imgUrl}
                  alt={`Ảnh ${idx + 1}`}
                  className="h-full w-full object-cover"
                />
                {idx === 0 && (
                  <span className="absolute bottom-1 left-1 rounded bg-brand-600/90 px-1.5 py-0.5 text-[11px] font-bold text-white">
                    Ảnh bìa
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => handleRemoveImage(idx)}
                  className="absolute top-1 right-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/70 text-white transition-opacity hover:bg-rose-600"
                >
                  <IconX size={11} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div>
          <label
            htmlFor="post-city"
            className="mb-1 block text-xs font-bold text-slate-700"
          >
            Thành phố / Điểm đến <span className="text-rose-500">*</span>
          </label>
          <input
            id="post-city"
            name="city"
            required
            list="community-cities-list"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="Ví dụ: Hội An"
            className="field text-xs sm:text-sm"
          />
          <datalist id="community-cities-list">
            {[
              "Hà Nội",
              "Đà Nẵng",
              "Hội An",
              "Huế",
              "Nha Trang",
              "Đà Lạt",
              "TP. Hồ Chí Minh",
            ].map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </div>

        <div>
          <label
            htmlFor="post-days"
            className="mb-1 block text-xs font-bold text-slate-700"
          >
            Số ngày đi
          </label>
          <input
            id="post-days"
            name="days"
            type="number"
            min={1}
            max={30}
            required
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            className="field text-xs sm:text-sm"
          />
        </div>

        <div>
          <label
            htmlFor="post-budget"
            className="mb-1 block text-xs font-bold text-slate-700"
          >
            Tổng chi phí (VNĐ)
          </label>
          <input
            id="post-budget"
            name="budgetVnd"
            type="number"
            min={0}
            step={50_000}
            required
            value={budgetVnd}
            onChange={(e) => setBudgetVnd(Number(e.target.value))}
            className="field text-xs sm:text-sm"
          />
        </div>
      </div>

      <div>
        <label
          htmlFor="post-tags"
          className="mb-1 block text-xs font-bold text-slate-700"
        >
          Nhãn / Từ khóa (cách nhau bằng dấu phẩy)
        </label>
        <input
          id="post-tags"
          name="tags"
          value={tags}
          onChange={(e) => setTags(e.target.value)}
          placeholder="Ví dụ: ẩm thực, check-in, tiết kiệm, sống ảo"
          className="field text-xs sm:text-sm"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
        {notice ? (
          <p
            role="status"
            className={`text-xs font-semibold ${
              notice.type === "error" ? "text-rose-600" : "text-emerald-600"
            }`}
          >
            {notice.text}
          </p>
        ) : (
          <span className="text-xs text-slate-500">
            Bài viết sẽ được đăng công khai lên bảng tin cộng đồng.
          </span>
        )}

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="btn btn-secondary !py-2 text-xs"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="btn btn-primary !py-2 text-xs"
          >
            {submitting ? "Đang đăng…" : "Đăng bài ngay"}
          </button>
        </div>
      </div>
    </form>
  );
}

/**
 * Modal hiển thị chi tiết toàn bộ bài viết, album ảnh và luồng bình luận
 */
function PostDetailModal({
  post,
  onClose,
  onLike,
  onDelete,
  canDelete,
  scrollToCommentId,
}: {
  post: CommunityPost;
  onClose: () => void;
  onLike: () => void;
  onDelete?: () => void;
  canDelete?: boolean;
  scrollToCommentId?: string | null;
}) {
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const images = post.images || [];
  const hasImages = images.length > 0;
  const currentImage = hasImages ? images[activeImageIdx] : null;

  // Đóng khi nhấn phím Escape
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs animate-in fade-in"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-slate-900/10"
      >
        {/* Header Modal */}
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-brand-600 to-indigo-600 text-xs font-bold text-white shadow-xs">
              {post.authorName.slice(0, 1).toUpperCase()}
            </span>
            <div>
              <p className="text-xs font-bold text-slate-900">
                {post.authorName}
              </p>
              <p className="text-[11px] text-slate-500">
                Đăng ngày{" "}
                {new Date(post.createdAt).toLocaleDateString("vi-VN")}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {canDelete && (
              <button
                type="button"
                onClick={onDelete}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 transition-colors shadow-2xs"
              >
                <IconTrash size={13} />
                Xóa bài
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700"
            >
              <IconX size={18} />
            </button>
          </div>
        </div>

        {/* Nội dung cuộn được */}
        <div className="flex-1 overflow-y-auto px-6 py-5 scrollbar-slim space-y-5">
          {/* Tag thông tin */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-3 py-1 text-xs font-bold text-brand-700 ring-1 ring-brand-200/60">
              <IconPin size={12} className="text-brand-600" />
              {post.city}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
              <IconCalendar size={12} className="text-slate-500" />
              {post.days} ngày
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700 ring-1 ring-emerald-200/60">
              <IconWallet size={12} />
              {formatVND(post.budgetVnd)}
            </span>
          </div>

          <h2 className="text-xl font-extrabold leading-snug tracking-tight text-slate-900 sm:text-2xl">
            {post.title}
          </h2>

          {/* Album ảnh hiển thị đẹp mắt */}
          {hasImages && (
            <div className="space-y-3">
              <div className="relative max-h-[380px] w-full overflow-hidden rounded-2xl bg-slate-900 shadow-md">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={currentImage!}
                  alt={post.title}
                  className="h-full w-full max-h-[380px] object-contain mx-auto"
                />
              </div>

              {/* Hàng ảnh thumbnail nếu có nhiều hơn 1 ảnh */}
              {images.length > 1 && (
                <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-slim">
                  {images.map((img, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setActiveImageIdx(i)}
                      className={`relative h-16 w-20 shrink-0 overflow-hidden rounded-xl border-2 transition-all ${
                        activeImageIdx === i
                          ? "border-brand-600 ring-2 ring-brand-200"
                          : "border-transparent opacity-70 hover:opacity-100"
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={img}
                        alt={`Ảnh nhỏ ${i + 1}`}
                        className="h-full w-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Nội dung chi tiết */}
          <div className="text-sm leading-relaxed text-slate-700 whitespace-pre-line sm:text-[15px]">
            {post.content || post.excerpt}
          </div>

          {/* Tags */}
          {post.tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5 border-t border-slate-100 pt-3">
              {post.tags.map((t) => (
                <span
                  key={t}
                  className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600"
                >
                  #{t}
                </span>
              ))}
            </div>
          )}

          {/* Khu vực bình luận */}
          <div className="border-t border-slate-200 pt-4">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold text-slate-900">
                Bình luận ({post.comments})
              </h3>
              <button
                type="button"
                onClick={onLike}
                className={`flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-all ${
                  post.likedByMe
                    ? "border-rose-200 bg-rose-50 text-rose-600 shadow-2xs"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                <IconHeart
                  size={14}
                  className={post.likedByMe ? "fill-current" : ""}
                />
                Thích ({post.likes})
              </button>
            </div>
            <CommentThread postId={post.id} count={post.comments} defaultOpen />
          </div>
        </div>
      </div>
    </div>
  );
}
