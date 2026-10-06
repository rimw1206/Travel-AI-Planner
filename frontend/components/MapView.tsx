import { useMemo } from "react";
import type { DayPlan } from "../lib/types";
import { TYPE_STYLE, DEFAULT_TYPE_STYLE } from "./ItineraryTimeline";
import { IconMap, IconPin, IconInfo, IconRoute } from "./Icons";

/**
 * Bản đồ tổng quan hành trình.
 *
 * Hiện tại render schematic (chưa nhúng tile map) — backend đã có sẵn
 * `/api/map/*` (vietmapService) nên bước tiếp theo chỉ là gọi API lấy toạ độ
 * thật và vẽ polyline. Pin vẫn được lấy dữ liệu từ timeline để 2 tab khớp nhau.
 */

interface Pin {
  id: string;
  label: string;
  type: string;
  order: number;
  /** Tỉ lệ 0–1 trong khung bản đồ */
  x: number;
  y: number;
}

/** Vị trí pin ổn định (không nhảy giữa các lần render) dựa trên thứ tự. */
function layoutPins(days: DayPlan[] | undefined): Pin[] {
  if (!days) return [];
  const pins: Pin[] = [];
  let i = 0;
  const total = days.reduce((s, d) => s + (d.items?.length ?? 0), 0) || 1;

  days.forEach((day) => {
    (day.items ?? []).forEach((item) => {
      const t = i / Math.max(total - 1, 1);
      pins.push({
        id: item.id ?? `${day.dayIndex}-${i}`,
        label: item.title,
        type: item.type,
        order: i + 1,
        // Quỹ đạo đường chéo nhẹ nhàng, có seed ổn định theo index
        x: 12 + t * 74 + (i % 3) * 3,
        y: 74 - t * 52 + ((i * 7) % 5) * 4,
      });
      i += 1;
    });
  });
  return pins;
}

export default function MapView({ days }: { days?: DayPlan[] }) {
  const pins = useMemo(() => layoutPins(days), [days]);

  const usedTypes = useMemo(() => {
    const set = new Set<string>();
    pins.forEach((p) => set.add(p.type));
    return Array.from(set);
  }, [pins]);

  const legend = usedTypes.length
    ? usedTypes
    : ["ATTRACTION", "FOOD", "HOTEL", "TRANSPORT"];

  return (
    <div className="card overflow-hidden">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/70 px-5 py-3.5">
        <h3 className="flex items-center gap-2 text-[15px] font-semibold text-slate-900">
          <span className="text-brand-600">
            <IconMap size={17} />
          </span>
          Bản đồ hành trình
        </h3>
        <span className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600">
          <IconPin size={12} />
          {pins.length} điểm
        </span>
      </div>

      {/* Khung bản đồ */}
      <div className="relative h-[440px] w-full overflow-hidden bg-[#eef4f8] sm:h-[520px]">
        {/* Lưới nền */}
        <div
          className="absolute inset-0 opacity-[0.5]"
          style={{
            backgroundImage:
              "linear-gradient(#cbd5e1 1px, transparent 1px), linear-gradient(90deg, #cbd5e1 1px, transparent 1px)",
            backgroundSize: "44px 44px",
          }}
          aria-hidden="true"
        />

        {/* Sông / đường mòn trang trí */}
        <svg
          className="absolute inset-0 h-full w-full"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path
            d="M0 68 C 20 60, 34 76, 52 66 S 84 52, 100 62"
            fill="none"
            stroke="#bae6fd"
            strokeWidth="4"
            vectorEffect="non-scaling-stroke"
          />
          <path
            d="M0 30 C 22 38, 40 22, 58 30 S 86 44, 100 34"
            fill="none"
            stroke="#dcfce7"
            strokeWidth="3"
            vectorEffect="non-scaling-stroke"
          />
        </svg>

        {/* Đường nối lần lượt các điểm (đại diện lộ trình) */}
        {pins.length > 1 && (
          <svg
            className="absolute inset-0 h-full w-full"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <polyline
              points={pins.map((p) => `${p.x},${p.y}`).join(" ")}
              fill="none"
              stroke="#4f46e5"
              strokeWidth="1.75"
              strokeDasharray="4 3"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
              opacity="0.55"
            />
          </svg>
        )}

        {/* Các pin */}
        {pins.map((pin) => {
          const style = TYPE_STYLE[pin.type] ?? DEFAULT_TYPE_STYLE;
          return (
            <div
              key={pin.id}
              className="group absolute -translate-x-1/2 -translate-y-full"
              style={{ left: `${pin.x}%`, top: `${pin.y}%` }}
              title={pin.label}
            >
              <span
                className={`flex h-7 w-7 items-center justify-center rounded-full border-2 border-white text-[11px] font-bold text-white shadow-md ring-1 ring-black/5 transition-transform group-hover:scale-110 ${style.dot}`}
              >
                {pin.order}
              </span>
              <span className="pointer-events-none absolute left-1/2 top-full mt-1 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-slate-900/90 px-2 py-1 text-[11px] font-medium text-white group-hover:block">
                {pin.label}
              </span>
            </div>
          );
        })}

        {/* Chú thích (legend) */}
        <div className="absolute bottom-3 left-3 flex flex-wrap gap-x-3 gap-y-1.5 rounded-lg border border-slate-200 bg-white/95 px-3 py-2 backdrop-blur">
          {legend.map((type) => {
            const style = TYPE_STYLE[type] ?? DEFAULT_TYPE_STYLE;
            return (
              <span
                key={type}
                className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600"
              >
                <span className={`h-2 w-2 rounded-full ${style.dot}`} />
                {style.label}
              </span>
            );
          })}
        </div>
      </div>

      {/* Ghi chú tích hợp */}
      <div className="flex items-start gap-2.5 border-t border-slate-100 bg-slate-50/50 px-5 py-3.5">
        <span className="mt-0.5 shrink-0 text-slate-400">
          <IconInfo size={15} />
        </span>
        <p className="text-xs leading-relaxed text-slate-500">
          Sơ đồ minh hoạ lộ trình theo thứ tự. Backend đã sẵn sàng endpoint{" "}
          <code className="rounded bg-slate-200/70 px-1 py-0.5 font-mono text-[11px] text-slate-700">
            /api/map/directions
          </code>{" "}
          và{" "}
          <code className="rounded bg-slate-200/70 px-1 py-0.5 font-mono text-[11px] text-slate-700">
            /api/map/distance-matrix
          </code>{" "}
          để thay bằng toạ độ thật — xem{" "}
          <span className="inline-flex items-center gap-1 font-medium text-brand-600">
            <IconRoute size={12} /> vietmapService
          </span>
          .
        </p>
      </div>
    </div>
  );
}
