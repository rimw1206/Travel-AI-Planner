import Link from "next/link";
import {
  IconPin,
  IconStarFilled,
  IconTag,
  IconBed,
  IconFood,
  IconSparkles,
} from "./Icons";
import { formatVndCompact, priceLevelLabel } from "../lib/format";
import { resolveCityImage } from "../lib/cityImages";
import type { Place } from "../lib/types";

export const CATEGORY_STYLE: Record<
  string,
  {
    bg: string;
    border: string;
    text: string;
    chip: string;
    dot: string;
    label: string;
    Icon: (props: { size?: number; className?: string }) => JSX.Element;
  }
> = {
  ATTRACTION: {
    bg: "bg-sky-50",
    border: "border-sky-200",
    text: "text-sky-700",
    chip: "bg-sky-50 text-sky-700 border-sky-200",
    dot: "bg-sky-500",
    label: "Tham quan",
    Icon: IconSparkles,
  },
  DINING: {
    bg: "bg-orange-50",
    border: "border-orange-200",
    text: "text-orange-700",
    chip: "bg-orange-50 text-orange-700 border-orange-200",
    dot: "bg-orange-500",
    label: "Ẩm thực",
    Icon: IconFood,
  },
  RESTAURANT: {
    bg: "bg-orange-50",
    border: "border-orange-200",
    text: "text-orange-700",
    chip: "bg-orange-50 text-orange-700 border-orange-200",
    dot: "bg-orange-500",
    label: "Ẩm thực",
    Icon: IconFood,
  },
  HOTEL: {
    bg: "bg-violet-50",
    border: "border-violet-200",
    text: "text-violet-700",
    chip: "bg-violet-50 text-violet-700 border-violet-200",
    dot: "bg-violet-500",
    label: "Lưu trú",
    Icon: IconBed,
  },
  ACTIVITY: {
    bg: "bg-emerald-50",
    border: "border-emerald-200",
    text: "text-emerald-700",
    chip: "bg-emerald-50 text-emerald-700 border-emerald-200",
    dot: "bg-emerald-500",
    label: "Trải nghiệm",
    Icon: IconSparkles,
  },
};

export const FALLBACK_STYLE = {
  bg: "bg-slate-50",
  border: "border-slate-200",
  text: "text-slate-700",
  chip: "bg-slate-50 text-slate-700 border-slate-200",
  dot: "bg-slate-400",
  label: "Địa điểm",
  Icon: IconPin,
};

export const PRICE_SOURCE_LABEL: Record<string, string> = {
  REAL_SAMPLE: "Bảng giá thực tế",
  MENU_AGGREGATED: "Tổng hợp thực đơn",
  ESTIMATED: "Ước tính",
  GOOGLE_PLACES: "Google Places",
  GROUNDED_SEARCH: "Dữ liệu tìm kiếm",
  ESTIMATED_LLM: "Ước tính bởi AI",
  MANUAL: "Cập nhật thủ công",
};

interface PlaceCardProps {
  place: Place;
  className?: string;
  showCategoryBadge?: boolean;
}

export default function PlaceCard({
  place,
  className = "",
  showCategoryBadge = true,
}: PlaceCardProps) {
  const style = CATEGORY_STYLE[place.category] ?? FALLBACK_STYLE;
  const rating = place.rating ?? 4.5;
  const free = (place.avgPriceVnd ?? 0) === 0;
  const imageSrc = resolveCityImage(place.city, place.category);

  return (
    <Link
      href={`/discover/${place.slug || place.id}`}
      className={`card group flex flex-col overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lift ${className}`}
    >
      {/* Ảnh đại diện theo danh mục / thành phố */}
      <div className="relative aspect-16/10 w-full overflow-hidden bg-slate-100 flex items-start justify-between p-3">
        <img
          src={imageSrc}
          alt={place.name}
          className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          loading="lazy"
        />
        {/* Lớp phủ gradient để text nổi bật */}
        <div className="absolute inset-0 bg-gradient-to-t from-slate-900/60 via-transparent to-black/20" />

        {/* Thanh màu danh mục trên đỉnh */}
        <span
          className={`absolute inset-x-0 top-0 h-1 ${style.dot}`}
          aria-hidden="true"
        />

        <span className="relative z-10 inline-flex items-center gap-1.5 rounded-full border border-white/60 bg-white/95 px-2.5 py-1 text-[11px] font-bold text-slate-800 backdrop-blur-md shadow-2xs">
          <style.Icon size={12} />
          {style.label}
        </span>

        <span className="relative z-10 flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-bold tabular-nums text-slate-800 shadow-2xs backdrop-blur-md">
          <IconStarFilled size={11} className="text-amber-400" />
          {rating.toFixed(1)}
        </span>
      </div>

      <div className="flex flex-1 flex-col p-4">
        <h3 className="text-[15px] font-bold leading-snug text-slate-900 transition-colors group-hover:text-brand-700 [text-wrap:balance]">
          {place.name}
        </h3>

        {place.description && (
          <p className="mt-1 line-clamp-2 text-[12.5px] leading-relaxed text-slate-600 [text-wrap:pretty]">
            {place.description}
          </p>
        )}

        <div className="mt-2.5 flex items-center gap-1.5 text-xs text-slate-500">
          <IconPin size={12} className="shrink-0 text-brand-600" />
          <span className="truncate">
            {place.address ? `${place.address}, ` : ""}
            <strong className="text-slate-700 font-semibold">{place.city}</strong>
          </span>
        </div>

        {/* Tags */}
        {place.tags.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {place.tags.slice(0, 3).map((t) => (
              <span
                key={t}
                className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700"
              >
                <IconTag size={9} />
                {t}
              </span>
            ))}
          </div>
        )}

        {/* Footer: giá + review */}
        <div className="mt-auto flex items-end justify-between gap-2 border-t border-slate-100 pt-3 mt-3">
          <div>
            <p className="text-[11px] uppercase font-bold tracking-wider text-slate-500">
              Chi phí dự kiến
            </p>
            <p className="text-sm font-bold tabular-nums text-slate-900">
              {free ? (
                <span className="text-emerald-700 font-bold">Miễn phí</span>
              ) : (
                <>
                  {formatVndCompact(place.avgPriceVnd ?? 0)}
                  {place.category === "HOTEL" && (
                    <span className="font-normal text-xs text-slate-500">/đêm</span>
                  )}
                </>
              )}
            </p>
          </div>

          <div className="text-right">
            <p className="text-[11px] uppercase font-bold tracking-wider text-slate-500">
              Hạng mức
            </p>
            <p className="text-xs font-bold tracking-wider text-slate-700 bg-slate-100 px-1.5 py-0.5 rounded">
              {priceLevelLabel(place.priceLevel)}
            </p>
          </div>
        </div>

        {place.reviewCount ? (
          <p className="mt-2 text-[11px] text-slate-500">
            {place.reviewCount.toLocaleString("vi-VN")} lượt đánh giá
            {place.priceSource && (
              <> · {PRICE_SOURCE_LABEL[place.priceSource] || place.priceSource}</>
            )}
          </p>
        ) : null}
      </div>
    </Link>
  );
}

export function StarRating({
  value,
  size = 14,
}: {
  value: number;
  size?: number;
}) {
  const full = Math.floor(value);
  const frac = value - full;

  return (
    <div
      className="inline-flex items-center gap-0.5 text-amber-500"
      aria-label={`${value} trên 5 sao`}
    >
      {Array.from({ length: 5 }, (_, i) => {
        const fill =
          i < full ? "text-amber-500" : i === full && frac >= 0.5 ? "text-amber-400" : "text-slate-300";
        return <IconStarFilled key={i} size={size} className={fill} />;
      })}
      <span className="ml-1 text-xs font-bold text-slate-700 tabular-nums">
        {value.toFixed(1)}
      </span>
    </div>
  );
}
