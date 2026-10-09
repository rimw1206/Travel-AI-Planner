"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import SiteHeader from "../../components/SiteHeader";
import CommentThread from "../../components/CommentThread";
import { apiFetch, useAuth } from "../../lib/auth";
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
import { formatVND } from "../../lib/format";
import type { CommunityPost, Place } from "../../lib/types";

type Tab = "all" | "featured" | string;

/**
 * Trang Cộng đồng — bảng tin kinh nghiệm du lịch.
 * Dữ liệu thật từ `GET /api/posts`; thích qua `POST /api/posts/:id/like`;
 * đăng bài qua `POST /api/posts` (cần đăng nhập).
 */
export default function CommunityPage() {
  const router = useRouter();
  const { user } = useAuth();
  const [tab, setTab] = useState<Tab>("all");
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [topPlaces, setTopPlaces] = useState<Place[]>([]);

  useEffect(() => {
    const ctrl = new AbortController();
    setLoading(true);
    apiFetch<{ data: CommunityPost[] }>("/posts", { signal: ctrl.signal })
      .then((res) => setPosts(res.data ?? []))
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

  // Địa điểm nổi bật cho khối "Địa điểm được nhắc nhiều" — đọc thẳng từ DB
  useEffect(() => {
    const ctrl = new AbortController();
    apiFetch<{ data: Place[] }>("/destinations?sort=-rating&limit=4", {
      signal: ctrl.signal,
    })
      .then((res) => setTopPlaces(res.data ?? []))
      .catch(() => setTopPlaces([]));
    return () => ctrl.abort();
  }, []);

  const cities = useMemo(
    () => Array.from(new Set(posts.map((p) => p.city))),
    [posts],
  );

  const filtered = useMemo(() => {
    if (tab === "all") return posts;
    if (tab === "featured") return posts.filter((p) => p.featured);
    return posts.filter((p) => p.city === tab);
  }, [posts, tab]);

  /**
   * Thích bài — mỗi user1 lần (PostLike unique bên backend).
   * Chưa đăng nhập → chuyển trang login; đã thích rồi → không làm gì.
   */
  async function toggleLike(id: string) {
    if (!user) {
      router.push(`/login?next=${encodeURIComponent("/community")}`);
      return;
    }
    const post = posts.find((p) => p.id === id);
    if (!post || post.likedByMe) return;

    // Optimistic: tăng ngay rồi mới gọi API
    setPosts((cur) =>
      cur.map((p) =>
        p.id === id ? { ...p, likes: p.likes + 1, likedByMe: true } : p,
      ),
    );
    try {
      await apiFetch(`/posts/${id}/like`, { method: "POST" });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      // Đã like từ trước (409) → giữ trạng tháiliked
      if (msg.includes("đã thích")) return;
      setPosts((cur) =>
        cur.map((p) =>
          p.id === id ? { ...p, likes: Math.max(0, p.likes - 1), likedByMe: false } : p,
        ),
      );
    }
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

        {/* Trạng thái tải / lỗi */}
        {loadError && (
          <p
            role="alert"
            className="mt-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            {loadError} — hãy kiểm tra backend (http://localhost:4000).
          </p>
        )}

        {/* Đăng bài */}
        <Composer onCreated={(p) => setPosts((prev) => [p, ...prev])} />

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

                    <div className="flex items-center gap-3">
                      <button
                        onClick={() => toggleLike(featured.id)}
                        aria-pressed={featured.likedByMe ?? false}
                        className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors ${
                          featured.likedByMe
                            ? "border-rose-200 bg-rose-50 text-rose-600"
                            : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                        }`}
                      >
                        <IconHeart
                          size={14}
                          className={featured.likedByMe ? "fill-current" : ""}
                        />
                        {featured.likes}
                      </button>

                      <CommentThread
                        postId={featured.id}
                        count={featured.comments}
                      />
                    </div>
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
            {topPlaces.length === 0 && (
              <p className="col-span-full py-6 text-center text-sm text-slate-500">
                Chưa có dữ liệu địa điểm.
              </p>
            )}
            {topPlaces.map((p) => (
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
            Bảng tin lấy thật từ{" "}
            <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px]">GET /api/posts</code>;
            mỗi user chỉ thích1 lần (bảng <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px]">PostLike</code>);
            bình luận lưu thật trong <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px]">Comment</code>;
            đăng bài / thích / bình luận đều cần đăng nhập.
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
  onLike,
}: {
  post: CommunityPost;
  onLike: () => void;
}) {
  const liked = post.likedByMe ?? false;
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

          <CommentThread postId={post.id} count={post.comments} />
        </div>
      </div>
    </article>
  );
}

/**
 * Ô đăng bài — hiển thị CTA đăng nhập nếu chưa có phiên,
 * ngược lại mở form gọi POST /api/posts.
 */
function Composer({
  onCreated,
}: {
  onCreated: (post: CommunityPost) => void;
}) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [city, setCity] = useState("");
  const [days, setDays] = useState(3);
  const [budgetVnd, setBudgetVnd] = useState(3_000_000);
  const [tags, setTags] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  if (!user) {
    return (
      <div className="card mt-7 flex flex-wrap items-center justify-between gap-3 border-dashed px-5 py-4">
        <p className="text-sm text-slate-600">
          Đăng nhập để chia sẻ kinh nghiệm chuyến đi của bạn với cộng đồng.
        </p>
        <Link href="/login?next=/community" className="btn btn-secondary !py-2 text-[13px]">
          Đăng nhập
        </Link>
      </div>
    );
  }

  if (!open) {
    return (
      <div className="mt-7">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="btn btn-secondary w-full justify-center !py-3 border-dashed"
        >
          <IconSparkles size={16} />
          Đăng bài chia sẻ kinh nghiệm
        </button>
      </div>
    );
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
        },
      });
      onCreated(res.data);
      setTitle("");
      setContent("");
      setCity("");
      setTags("");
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
      className="card mt-7 space-y-4 border-brand-200 p-5"
    >
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-semibold text-slate-900">
          Đăng bài chia sẻ
        </p>
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            setNotice(null);
          }}
          className="text-sm font-medium text-slate-500 hover:text-slate-700"
        >
          Đóng
        </button>
      </div>

      <div>
        <label htmlFor="post-title" className="mb-1.5 block text-sm font-medium text-slate-700">
          Tiêu đề
        </label>
        <input
          id="post-title"
          name="title"
          required
          minLength={3}
          maxLength={140}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Ví dụ: 3 ngày 2 đêm ở Hội An với 3 triệu đồng"
          className="field"
        />
      </div>

      <div>
        <label htmlFor="post-content" className="mb-1.5 block text-sm font-medium text-slate-700">
          Nội dung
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
          placeholder="Chia sẻ chi tiết: lịch trình, chi phí, địa điểm nên ghé…"
          className="field !h-auto resize-y"
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div>
          <label htmlFor="post-city" className="mb-1.5 block text-sm font-medium text-slate-700">
            Thành phố
          </label>
          <input
            id="post-city"
            name="city"
            required
            list="community-cities"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="Hội An"
            className="field"
          />
          <datalist id="community-cities">
            {["Hà Nội", "Đà Nẵng", "Hội An", "Huế", "Nha Trang", "Đà Lạt", "TP. Hồ Chí Minh"].map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </div>
        <div>
          <label htmlFor="post-days" className="mb-1.5 block text-sm font-medium text-slate-700">
            Số ngày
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
            className="field"
          />
        </div>
        <div>
          <label htmlFor="post-budget" className="mb-1.5 block text-sm font-medium text-slate-700">
            Ngân sách (VNĐ)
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
            className="field"
          />
        </div>
      </div>

      <div>
        <label htmlFor="post-tags" className="mb-1.5 block text-sm font-medium text-slate-700">
          Nhãn (cách nhau dấu phẩy)
        </label>
        <input
          id="post-tags"
          name="tags"
          value={tags}
          onChange={(e) => setTags(e.target.value)}
          placeholder="budget, phượt, ăn uống"
          className="field"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        {notice ? (
          <p
            role="status"
            className={`text-[13px] ${
              notice.type === "error" ? "text-red-600" : "text-emerald-600"
            }`}
          >
            {notice.text}
          </p>
        ) : (
          <span className="text-xs text-slate-400">
            Bài viết hiển thị công khai ngay sau khi đăng.
          </span>
        )}
        <button type="submit" disabled={submitting} className="btn btn-primary">
          {submitting ? "Đang đăng…" : "Đăng bài"}
        </button>
      </div>
    </form>
  );
}
