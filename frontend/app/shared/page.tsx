"use client";

import { useState } from "react";
import Link from "next/link";
import SiteHeader from "../../components/SiteHeader";
import ItineraryTimeline from "../../components/ItineraryTimeline";
import BudgetSummary from "../../components/BudgetSummary";
import {
  IconLink,
  IconPrinter,
  IconPin,
  IconCalendar,
  IconUsers,
  IconSparkles,
} from "../../components/Icons";
import { formatVND, formatDateVN } from "../../lib/format";
import type { BudgetSummary as BudgetSummaryData, DayPlan } from "../../lib/types";

/**
 * Trang chia sẻ công khai (read-only) — hỗ trợ in / xuất PDF.
 * Dữ liệu mẫu; khi có backend thì đọc theo `tripId` từ query string.
 */
const SHARED = {
  authorName: "Võ Đạt Hải",
  title: "Khám phá Đà Nẵng — Hội An",
  destination: "Đà Nẵng",
  days: 3,
  nights: 2,
  people: 2,
  date: "2026-10-15",
  budget: {
    totalBudgetVnd: 5_000_000,
    estimatedTotalCostVnd: 4_200_000,
    isOverBudget: false,
    overBudgetByVnd: 0,
  } as BudgetSummaryData,
  itinerary: [
    {
      dayIndex: 1,
      theme: "Đến Đà Nẵng & khám phá biển Mỹ Khê",
      estimatedCostVnd: 1_150_000,
      items: [
        {
          id: "s1",
          time: "09:00",
          title: "Sân bay Đà Nẵng → khách sạn",
          description:
            "Đón taxi về khách sạn ven biển Mỹ Khê, cất hành lý và nghỉ ngắn.",
          type: "TRANSPORT" as const,
          costVnd: 150_000,
        },
        {
          id: "s2",
          time: "11:30",
          title: "Mì Quảng Bà Mua",
          description: "Ăn trưa đặc sản Mì Quảng ếch / tôm thịt.",
          type: "RESTAURANT" as const,
          costVnd: 100_000,
        },
        {
          id: "s3",
          time: "15:00",
          title: "Bán đảo Sơn Trà & Chùa Linh Ứng",
          description:
            "Thuê xe máy tham quan Chùa Linh Ứng, ngắm toàn cảnh thành phố.",
          type: "ATTRACTION" as const,
          costVnd: 150_000,
        },
      ],
    },
    {
      dayIndex: 2,
      theme: "Hội An cổ kính",
      estimatedCostVnd: 1_800_000,
      items: [
        {
          id: "s4",
          time: "07:30",
          title: "Bún chả cá Bà Phiến",
          description: "Ăn sáng nhẹ nhàng trước khi lên đường.",
          type: "RESTAURANT" as const,
          costVnd: 80_000,
        },
        {
          id: "s5",
          time: "14:00",
          title: "Phố cổ Hội An",
          description:
            "Di chuyển vào Hội An, dạo phố cổ, tham quan chùa Cầu và thưởng thức nước Mót.",
          type: "ATTRACTION" as const,
          costVnd: 500_000,
        },
      ],
    },
  ] as DayPlan[],
};

export default function PublicSharePage() {
  const [copied, setCopied] = useState(false);

  function handleCopyLink() {
    if (typeof navigator === "undefined" || !navigator.clipboard) return;
    navigator.clipboard.writeText(window.location.href).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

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
            {SHARED.title}
          </h1>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-2 text-sm text-slate-600">
            <MetaChip icon={<IconPin size={14} />} text={SHARED.destination} />
            <MetaChip
              icon={<IconCalendar size={14} />}
              text={`${SHARED.days} ngày ${SHARED.nights} đêm`}
            />
            <MetaChip icon={<IconUsers size={14} />} text={`${SHARED.people} người`} />
            <MetaChip text={formatDateVN(SHARED.date)} />
            <MetaChip text={`bởi ${SHARED.authorName}`} />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 pb-16 sm:px-6">
        {/* Thanh công cụ — ẩn khi in */}
        <div className="card -mt-6 relative z-10 flex flex-wrap items-center justify-between gap-4 p-4 print:hidden">
          <div className="text-sm text-slate-600">
            Tổng ngân sách dự kiến
            <strong className="ml-2 text-lg font-bold tabular-nums text-slate-900">
              {formatVND(SHARED.budget.totalBudgetVnd)}
            </strong>
          </div>

          <div className="flex gap-2">
            <button onClick={handleCopyLink} className="btn btn-secondary">
              <IconLink size={15} />
              {copied ? "Đã sao chép" : "Sao chép liên kết"}
            </button>
            <button
              onClick={() => window.print()}
              className="btn btn-primary"
            >
              <IconPrinter size={15} />
              Xuất PDF
            </button>
          </div>
        </div>

        {/* Ngân sách */}
        <div className="mt-6">
          <BudgetSummary data={SHARED.budget} people={SHARED.people} days={SHARED.days} />
        </div>

        {/* Timeline */}
        <section className="card mt-6 overflow-hidden">
          <div className="border-b border-slate-100 bg-slate-50/70 px-5 py-4">
            <h2 className="text-[15px] font-semibold text-slate-900">
              Chi tiết chuyến đi
            </h2>
          </div>
          <div className="p-5">
            <ItineraryTimeline days={SHARED.itinerary} />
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
