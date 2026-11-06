"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import SiteHeader from "../../../components/SiteHeader";
import ItineraryTimeline from "../../../components/ItineraryTimeline";
import BudgetSummary from "../../../components/BudgetSummary";
import {
  IconLink,
  IconPrinter,
  IconPin,
  IconCalendar,
  IconUsers,
  IconSparkles,
  IconAlert,
} from "../../../components/Icons";
import { formatVND, formatDateVN } from "../../../lib/format";
import { apiFetch } from "../../../lib/auth";
import { hydrateFromTrip, type ApiTrip } from "../../../lib/tripMapper";
import type { PlannerResult } from "../../../lib/types";

/**
 * Trang chia sẻ công khai (read-only) — GET /api/trips/shared/:slug.
 * Trip riêng tư / sai slug → 404 (backend không phân biệt 403 để không lộ tồn tại).
 * Hỗ trợ in / xuất PDF qua window.print().
 */
export default function SharedTripPage() {
  const params = useParams<{ slug: string }>();
  const slug = Array.isArray(params?.slug) ? params.slug[0] : (params?.slug ?? "");

  const [result, setResult] = useState<PlannerResult | null>(null);
  const [meta, setMeta] = useState<{
    date: string;
    authorName: string;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    setLoading(true);
    apiFetch<{ data: ApiTrip }>(`/trips/shared/${encodeURIComponent(slug)}`)
      .then((res) => {
        if (cancelled) return;
        setResult(hydrateFromTrip(res.data));
        setMeta({
          date: res.data.createdAt ?? new Date().toISOString(),
          authorName: res.data.user?.name || "Nhà lập kế hoạch",
        });
      })
      .catch(() => {
        if (!cancelled) setNotFound(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  function handleCopyLink() {
    if (typeof navigator === "undefined" || !navigator.clipboard) return;
    navigator.clipboard.writeText(window.location.href).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  // Đang tải
  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50">
        <SiteHeader active="/shared" />
        <main className="mx-auto max-w-4xl px-4 py-16 text-center text-sm text-slate-500">
          Đang tải lịch trình chia sẻ…
        </main>
      </div>
    );
  }

  // Sai slug / riêng tư / đã gỡ chia sẻ
  if (notFound || !result) {
    return (
      <div className="min-h-screen bg-slate-50">
        <SiteHeader active="/shared" />
        <main className="mx-auto max-w-4xl px-4 py-16">
          <div className="card mx-auto flex max-w-md flex-col items-center gap-3 border-dashed px-6 py-14 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-slate-100 text-slate-500">
              <IconAlert size={26} />
            </span>
            <h1 className="text-xl font-bold text-slate-900">
              Không tìm thấy lịch trình
            </h1>
            <p className="max-w-sm text-sm leading-relaxed text-slate-500">
              Liên kết không đúng, lịch trình đã bị gỡ hoặc đang ở chế độ riêng tư.
            </p>
            <Link href="/" className="btn btn-primary mt-2">
              <IconSparkles size={16} />
              Tạo lịch trình của bạn
            </Link>
          </div>
        </main>
      </div>
    );
  }

  const nights = Math.max(result.intent.days - 1, 0);

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Navbar — ẩn khi in */}
      <div className="print:hidden">
        <SiteHeader active="/shared" />
      </div>

      {/* Hero */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-4xl px-4 py-10 text-center sm:px-6 sm:py-14">
          <span className="inline-flex items-center gap-2 rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700">
            <IconSparkles size={13} />
            Lịch trình được chia sẻ
          </span>

          <h1 className="mt-5 text-2xl font-bold leading-tight tracking-tight text-slate-900 sm:text-4xl">
            {result.title}
          </h1>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-2 text-sm text-slate-600">
            <MetaChip icon={<IconPin size={14} />} text={result.intent.city} />
            <MetaChip
              icon={<IconCalendar size={14} />}
              text={`${result.intent.days} ngày ${nights} đêm`}
            />
            <MetaChip icon={<IconUsers size={14} />} text={`${result.intent.people} người`} />
            {meta && <MetaChip text={formatDateVN(meta.date)} />}
            {meta && <MetaChip text={`bởi ${meta.authorName}`} />}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 pb-16 sm:px-6">
        {/* Thanh công cụ — ẩn khi in */}
        <div className="card relative z-10 -mt-6 flex flex-wrap items-center justify-between gap-4 p-4 print:hidden">
          <div className="text-sm text-slate-600">
            Tổng ngân sách dự kiến
            <strong className="ml-2 text-lg font-bold tabular-nums text-slate-900">
              {formatVND(result.budgetSummary.totalBudgetVnd)}
            </strong>
          </div>

          <div className="flex gap-2">
            <button onClick={handleCopyLink} className="btn btn-secondary">
              <IconLink size={15} />
              {copied ? "Đã sao chép" : "Sao chép liên kết"}
            </button>
            <button onClick={() => window.print()} className="btn btn-primary">
              <IconPrinter size={15} />
              Xuất PDF
            </button>
          </div>
        </div>

        {/* Ngân sách */}
        <div className="mt-6">
          <BudgetSummary
            data={result.budgetSummary}
            people={result.intent.people}
            days={result.intent.days}
            activitiesCost={result.activitiesCost}
            hotelCost={result.hotelCost}
          />
        </div>

        {/* Timeline — read-only (không truyền handler chỉnh sửa) */}
        <section className="card mt-6 overflow-hidden">
          <div className="border-b border-slate-100 bg-slate-50/70 px-5 py-4">
            <h2 className="text-[15px] font-semibold text-slate-900">
              Chi tiết chuyến đi
            </h2>
          </div>
          <div className="p-5">
            <ItineraryTimeline days={result.days} />
          </div>
        </section>

        {/* CTA — ẩn khi in */}
        <section className="card mt-10 overflow-hidden border-brand-200 bg-brand-600 p-8 text-center text-white print:hidden">
          <h2 className="text-xl font-bold sm:text-2xl">
            Bạn đã sẵn sàng cho chuyến đi của riêng mình?
          </h2>
          <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-brand-100">
            Trợ lý AI sẽ giúp bạn lên kế hoạch chi tiết chỉ trong vài giây —
            với pipeline cố định, mọi bước đều kiểm chứng được.
          </p>
          <Link href="/" className="btn btn-secondary mt-6 !px-6 !py-3">
            <IconSparkles size={16} />
            Tạo lịch trình của bạn
          </Link>
        </section>
      </main>
    </div>
  );
}

function MetaChip({ icon, text }: { icon?: JSX.Element; text: string }) {
  return (
    <span className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5">
      {icon && <span className="text-brand-500">{icon}</span>}
      <span className="font-medium text-slate-700">{text}</span>
    </span>
  );
}
