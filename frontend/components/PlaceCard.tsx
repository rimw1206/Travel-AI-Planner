import Link from "next/link";
import type { Place } from "../lib/types";
import { formatVndCompact } from "../lib/format";
import { getCityImage } from "../lib/cityImages";
import {
  IconStarFilled,
  IconPin,
  IconBed,
  IconFood,
  IconCamera,
  IconTag,
} from "./Icons";

/** Màu + nhãn theo category — khớp enum PlaceCategory. */
export const CATEGORY_STYLE: Record<
  string,
  { label: string; chip: string; Icon: (p: { size?: number }) => JSX.Element; dot: string }
> = {
  HOTEL: {
    label: "Khách sạn",
    chip: "bg-violet-50 text-violet-700 border-violet-200",
    Icon: IconBed,
    dot: "bg-violet-500",
  },
  RESTAURANT: {
    label: "Ẩm thực",
    chip: "bg-orange-50 text-orange-700 border-orange-200",
    Icon: IconFood,
    dot: "bg-orange-500",
  },
  ATTRACTION: {
    label: "Tham quan",
    chip: "bg-sky-50 text-sky-700 border-sky-200",
    Icon: IconPin,
    dot: "bg-sky-500",
  },
  ACTIVITY: {
    label: "Hoạt động",
    chip: "bg-emerald-50 text-emerald-700 border-emerald-200",
    Icon: IconCamera,
    dot: "bg-emerald-500",
  },
};

export const FALLBACK_STYLE = CATEGORY_STYLE.ATTRACTION;

export function priceLevelLabel(level?: number | null): string {
  switch (level) {
    case 1:
      return "$";
    case 2:
      return "$$";
    case 3:
      return "$$$";
    case 4:
      return "$$$$";
    default:
      return "—";
  }
}

export const PRICE_SOURCE_LABEL: Record<string, string> = {
  GOOGLE_PLACES: "Google Places",
  GROUNDED_SEARCH: "Đã xác minh (Grounding)",
  ESTIMATED_LLM: "Ước lượng (LLM)",
  MANUAL: "Hệ thống kiểm duyệt",
};

export default function PlaceCard({ place }: { place: Place }) {
  const style = CATEGORY_STYLE[place.category] ?? FALLBACK_STYLE;
  const slug = place.slug ?? place.id;
  const rating = place.rating ?? 0;
  const free = (place.avgPriceVnd ?? 0) === 0;

  // Lấy ảnh địa điểm, nếu không có lấy ảnh đại diện thành phố
  const rawImage =
    Array.isArray(place.images) && place.images.length > 0
      ? typeof place.images[0] === "string"
        ? place.images[0]
        : (place.images[0] as any)?.url || null
      : null;

  const displayImage = rawImage || getCityImage(place.city);

  return (
    <Link
      href={`/discover/${slug}`}
      className="card group flex flex-col overflow-hidden transition-all duration-300 hover:-translate-y-1 hover:shadow-lift border-slate-200/90"
    >
      {/* Ảnh bìa địa điểm */}
      <div className="relative flex h-36 items-start justify-between p-3.5 overflow-hidden bg-slate-800">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={displayImage}
          alt={place.name}
          className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105 opacity-90"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-black/20 to-transparent" />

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
        <h3 className="text-[15px] font-bold leading-snug text-slate-900 transition-colors group-hover:text-brand-700">
          {place.name}
        </h3>

        {place.description && (
          <p className="mt-1 line-clamp-2 text-[12.5px] leading-relaxed text-slate-600">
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
                className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[10.5px] font-medium text-slate-600"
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
            <p className="text-[10px] uppercase font-semibold tracking-wider text-slate-400">
              Chi phí dự kiến
            </p>
            <p className="text-sm font-bold tabular-nums text-slate-900">
              {free ? (
                <span className="text-emerald-600">Miễn phí</span>
              ) : (
                <>
                  {formatVndCompact(place.avgPriceVnd ?? 0)}
                  {place.category === "HOTEL" && (
                    <span className="font-normal text-xs text-slate-400">/đêm</span>
                  )}
                </>
              )}
            </p>
          </div>

          <div className="text-right">
            <p className="text-[10px] uppercase font-semibold tracking-wider text-slate-400">
              Hạng mức
            </p>
            <p className="text-xs font-bold tracking-wider text-slate-700 bg-slate-100 px-1.5 py-0.5 rounded">
              {priceLevelLabel(place.priceLevel)}
            </p>
          </div>
        </div>

        {place.reviewCount ? (
          <p className="mt-2 text-[10.5px] text-slate-400">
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
  return (
    <span
      className="inline-flex items-center gap-0.5"
      aria-label={`${value.toFixed(1)} trên 5 sao`}
    >
      {[1, 2, 3, 4, 5].map((i) => (
        <IconStarFilled
          key={i}
          size={size}
          className={
            i <= Math.round(value) ? "text-amber-400" : "text-slate-200"
          }
        />
      ))}
    </span>
  );
}
