"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import SiteHeader from "../../components/SiteHeader";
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
} from "../../components/Icons";
import { MOCK_POSTS, MOCK_PLACES } from "../../lib/mockPlaces";
import { formatVND } from "../../lib/format";
import type { CommunityPost } from "../../lib/types";

type Tab = "all" | "featured" | string;

/**
 * Trang Cộng đồng — bảng tin kinh nghiệm du lịch.
 *
 * Dữ liệu theo model `Post` trong prisma/schema.prisma.
 * Backend CHƯA có route cho Post (không có postController/postRoutes),
 * nên phần này chạy hoàn toàn trên mock.
 */
export default function CommunityPage() {
  const [tab, setTab] = useState<Tab>("all");
  const [likedPosts, setLikedPosts] = useState<string[]>([]);
  const [posts, setPosts] = useState<CommunityPost[]>(MOCK_POSTS);

  const cities = useMemo(
    () => Array.from(new Set(posts.map((p) => p.city))),
    [posts],
  );

  const filtered = useMemo(() => {
    if (tab === "all") return posts;
    if (tab === "featured") return posts.filter((p) => p.featured);
    return posts.filter((p) => p.city === tab);
  }, [posts, tab]);

  function toggleLike(id: string) {
    setLikedPosts((prev) => {
      const liked = prev.includes(id);
      setPosts((cur) =>
        cur.map((p) =>
          p.id === id
            ? { ...p, likes: p.likes + (liked ? -1 : 1) }
            : p,
        ),
      );
      return liked ? prev.filter((x) => x !== id) : [...prev, id];
    });
  }

  const totalLikes = posts.reduce((s, p) => s + p.likes, 0);
  const featured = posts.find((p) => p.featured);

  return (
    <div className="min-h-screen bg-slate-50">
      <SiteHeader active="/community" />

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {/* Header */}
        <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <p className="eyebrow text-brand-600">Cộng đồng</p>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Kinh nghiệm du lịch từ người thật
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
              Những chuyến đi đã thực hiện, chi tiết từng khoản — dùng làm
              nguồn tham khảo cho kế hoạch của riêng bạn.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="card flex items-center gap-4 px-4 py-3">
              <Stat label="Bài viết" value={posts.length} />
              <span className="h-8 w-px bg-slate-200" />
              <Stat label="Lượt thích" value={totalLikes} />
            </div>
            <Link href="/" className="btn btn-primary">
              <IconSparkles size={16} />
              Tạo hành trình
            </Link>
          </div>
        </div>

        {/* Bài nổi bật */}
        {featured && tab === "all" && (
          <section className="mt-7" aria-label="Bài viết nổi bật">
            <article className="card overflow-hidden border-brand-200">
              <div className="grid grid-cols-1 md:grid-cols-3">
                {/* Thanh màu — thay ảnh bìa */}
                <div className="relative flex min-h-[160px] flex-col justify-between bg-gradient-to-br from-brand-600 to-brand-800 p-5 md:col-span-1">
                  <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-white/20 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur">
                    <IconStarFilled size={12} />
                    Nổi bật
                  </span>
                  <div className="text-white">
                    <p className="text-3xl font-bold tabular-nums">
                      {featured.likes.toLocaleString("vi-VN")}
                    </p>
                    <p className="text-xs text-brand-100">lượt thích</p>
                  </div>
                </div>

                <div className="p-6 md:col-span-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="flex items-center gap-1">
                      <IconPin size={12} className="text-brand-500" />
                      {featured.city}
                    </span>
                    <span className="flex items-center gap-1">
                      <IconCalendar size={12} className="text-brand-500" />
                      {featured.days} ngày
                    </span>
                    <span className="flex items-center gap-1">
                      <IconWallet size={12} className="text-brand-500" />
                      {formatVND(featured.budgetVnd)}
                    </span>
                  </div>

                  <h2 className="mt-3 text-xl font-bold leading-snug tracking-tight text-slate-900">
                    {featured.title}
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">
                    {featured.excerpt}
                  </p>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-100 text-[11px] font-bold text-brand-700">
                        {featured.authorName.slice(0, 1).toUpperCase()}
                      </span>
                      <span className="text-sm font-medium text-slate-700">
                        {featured.authorName}
                      </span>
                    </div>

                    <button
                      onClick={() => toggleLike(featured.id)}
                      aria-pressed={likedPosts.includes(featured.id)}
                      className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors ${
                        likedPosts.includes(featured.id)
                          ? "border-rose-200 bg-rose-50 text-rose-600"
                          : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                      }`}
                    >
                      <IconHeart
                        size={14}
                        className={
                          likedPosts.includes(featured.id) ? "fill-current" : ""
                        }
                      />
                      {featured.likes}
                    </button>
                  </div>
                </div>
              </div>
            </article>
          </section>
        )}

        {/* Tabs lọc */}
        <div
          role="tablist"
          aria-label="Lọc bài viết"
          className="mt-7 flex flex-wrap gap-2 border-b border-slate-200 pb-3"
        >
          {(
            [
              ["all", "Tất cả"],
              ["featured", "Nổi bật"],
              ...cities.map((c) => [c, c] as [string, string]),
            ] as Array<[Tab, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              role="tab"
              aria-selected={tab === key}
              onClick={() => setTab(key)}
              className={`rounded-full border px-3.5 py-1.5 text-[13px] font-medium transition-colors ${
                tab === key
                  ? "border-brand-600 bg-brand-600 text-white"
                  : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Danh sách bài */}
        {filtered.length > 0 ? (
          <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {filtered.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                liked={likedPosts.includes(post.id)}
                onLike={() => toggleLike(post.id)}
              />
            ))}
          </div>
        ) : (
          <div className="card mt-6 flex flex-col items-center gap-3 border-dashed px-6 py-16 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-slate-100 text-slate-400">
              <IconBook size={26} />
            </span>
            <h2 className="text-lg font-semibold text-slate-900">
              Chưa có bài viết nào
            </h2>
            <p className="max-w-sm text-sm text-slate-500">
              Không có bài viết phù hợp với bộ lọc này.
            </p>
            <button onClick={() => setTab("all")} className="btn btn-primary mt-1">
              Xem tất cả
            </button>
          </div>
        )}

        {/* Gợi ý địa điểm phổ biến */}
        <section className="mt-12" aria-labelledby="popular-h">
          <div className="flex items-center justify-between gap-3">
            <h2
              id="popular-h"
              className="flex items-center gap-2 text-lg font-bold tracking-tight text-slate-900"
            >
              <span className="text-brand-600">
                <IconTrend size={17} />
              </span>
              Địa điểm được nhắc nhiều
            </h2>
            <Link
              href="/discover"
              className="text-sm font-medium text-brand-600 hover:text-brand-700"
            >
              Khám phá tất cả →
            </Link>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
            {MOCK_PLACES.filter((p) => (p.popularity ?? 0) >= 94)
              .slice(0, 4)
              .map((p) => (
                <Link
                  key={p.id}
                  href={`/discover/${p.slug ?? p.id}`}
                  className="card group p-4 transition-all hover:-translate-y-0.5 hover:shadow-lift"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
                      <IconStarFilled size={16} />
                    </span>
                    <span className="text-xs font-bold tabular-nums text-amber-500">
                      {(p.rating ?? 0).toFixed(1)}
                    </span>
                  </div>
                  <p className="mt-3 text-sm font-semibold leading-snug text-slate-900 transition-colors group-hover:text-brand-700">
                    {p.name}
                  </p>
                  <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
                    <IconPin size={11} />
                    {p.city}
                  </p>
                </Link>
              ))}
          </div>
        </section>

        {/* Ghi chú kỹ thuật */}
        <div className="mt-10 rounded-xl border border-slate-200 bg-white p-5">
          <p className="eyebrow flex items-center gap-1.5 text-slate-400">
            <IconComment size={12} /> Trạng thái tích hợp
          </p>
          <p className="mt-2 text-[13px] leading-relaxed text-slate-600">
            Model <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px]">Post</code>{" "}
            đã có trong schema nhưng backend chưa có{" "}
            <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px]">postController</code> /
            <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px]"> postRoutes</code>.
            Cần bổ sung để bài viết được lưu thật thay vì mock.
          </p>
        </div>
      </main>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <p className="text-lg font-bold tabular-nums text-slate-900">
        {value.toLocaleString("vi-VN")}
      </p>
      <p className="text-[11px] uppercase tracking-wide text-slate-400">
        {label}
      </p>
    </div>
  );
}

function PostCard({
  post,
  liked,
  onLike,
}: {
  post: CommunityPost;
  liked: boolean;
  onLike: () => void;
}) {
  return (
    <article className="card flex flex-col p-5 transition-all hover:-translate-y-0.5 hover:shadow-lift">
      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
        <span className="flex items-center gap-1 rounded-md bg-slate-100 px-1.5 py-0.5 font-medium text-slate-600">
          <IconPin size={11} />
          {post.city}
        </span>
        <span className="flex items-center gap-1">
          <IconCalendar size={11} />
          {post.days} ngày
        </span>
        <span className="flex items-center gap-1 font-medium text-brand-600">
          <IconWallet size={11} />
          {formatVND(post.budgetVnd)}
        </span>
      </div>

      <h3 className="mt-3 line-clamp-2 text-[15px] font-semibold leading-snug text-slate-900">
        {post.title}
      </h3>
      <p className="mt-2 line-clamp-3 flex-1 text-[13px] leading-relaxed text-slate-600">
        {post.excerpt}
      </p>

      {post.tags.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {post.tags.map((t) => (
            <span
              key={t}
              className="rounded-md bg-accent-50 px-1.5 py-0.5 text-[11px] font-medium text-accent-700"
            >
              #{t}
            </span>
          ))}
        </div>
      )}

      <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3.5">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-100 text-[11px] font-bold text-brand-700">
            {post.authorName.slice(0, 1).toUpperCase()}
          </span>
          <span className="text-[13px] font-medium text-slate-700">
            {post.authorName}
          </span>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={onLike}
            aria-pressed={liked}
            aria-label={`Thích bài "${post.title}"`}
            className={`flex items-center gap-1 text-xs font-medium transition-colors ${
              liked ? "text-rose-600" : "text-slate-500 hover:text-slate-700"
            }`}
          >
            <IconHeart size={14} className={liked ? "fill-current" : ""} />
            {post.likes}
          </button>
          <span className="flex items-center gap-1 text-xs text-slate-400">
            <IconComment size={14} />
            {post.comments}
          </span>
        </div>
      </div>
    </article>
  );
}
