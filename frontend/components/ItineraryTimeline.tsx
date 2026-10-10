import type { Activity, DayPlan } from "../lib/types";
import { formatVND } from "../lib/format";
import {
  activityIcon,
  IconClock,
  IconPin,
  IconSparkles,
} from "./Icons";

export type { Activity, DayPlan };

/** Màu chip theo loại hoạt động — đồng bộ với legend của MapView. */
export const TYPE_STYLE: Record<
  string,
  { label: string; dot: string; chip: string; text: string }
> = {
  HOTEL: {
    label: "Lưu trú",
    dot: "bg-violet-500",
    chip: "bg-violet-50 text-violet-700 border-violet-200",
    text: "text-violet-700",
  },
  RESTAURANT: {
    label: "Ăn uống",
    dot: "bg-orange-500",
    chip: "bg-orange-50 text-orange-700 border-orange-200",
    text: "text-orange-700",
  },
  FOOD: {
    label: "Ăn uống",
    dot: "bg-orange-500",
    chip: "bg-orange-50 text-orange-700 border-orange-200",
    text: "text-orange-700",
  },
  ATTRACTION: {
    label: "Tham quan",
    dot: "bg-sky-500",
    chip: "bg-sky-50 text-sky-700 border-sky-200",
    text: "text-sky-700",
  },
  ACTIVITY: {
    label: "Hoạt động",
    dot: "bg-emerald-500",
    chip: "bg-emerald-50 text-emerald-700 border-emerald-200",
    text: "text-emerald-700",
  },
  TRANSPORT: {
    label: "Di chuyển",
    dot: "bg-slate-500",
    chip: "bg-slate-100 text-slate-600 border-slate-200",
    text: "text-slate-600",
  },
};

export const DEFAULT_TYPE_STYLE = TYPE_STYLE.ATTRACTION;

/**
 * Timeline hành trình theo ngày.
 * Cấu trúc: card ngày → danh sách activity dạng timeline dọc có mốc giờ.
 */
export default function ItineraryTimeline({ days }: { days?: DayPlan[] }) {
  if (!days || days.length === 0) {
    return (
      <div className="card flex flex-col items-center justify-center gap-2 px-6 py-14 text-center">
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-400">
          <IconClock size={20} />
        </span>
        <p className="text-sm font-medium text-slate-700">
          Chưa có dữ liệu lịch trình
        </p>
        <p className="max-w-sm text-sm text-slate-500">
          Nhập yêu cầu ở ô phía trên để hệ thống tạo lịch trình mẫu.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {days.map((day) => {
        const items = day.items ?? [];
        const count = items.length;

        return (
          <article
            key={day.dayIndex}
            className="card overflow-hidden"
            aria-labelledby={`day-${day.dayIndex}`}
          >
            {/* Header ngày */}
            <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/70 px-5 py-4">
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 flex-col items-center justify-center rounded-lg bg-brand-600 text-[11px] font-bold leading-none text-white">
                  <span className="text-[13px]">{day.dayIndex}</span>
                </span>
                <div>
                  <h3
                    id={`day-${day.dayIndex}`}
                    className="text-[15px] font-semibold text-slate-900"
                  >
                    Ngày {day.dayIndex}
                  </h3>
                  {day.theme && (
                    <p className="text-xs text-slate-500">{day.theme}</p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {day.route && day.route.totalDistanceKm > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs font-medium text-sky-700">
                    🚗 {day.route.totalDistanceKm} km (~{day.route.estimatedTravelMinutes}p)
                  </span>
                )}
                <span className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-500">
                  {count} hoạt động
                </span>
                <span className="rounded-full border border-brand-100 bg-brand-50 px-2.5 py-1 text-xs font-semibold tabular-nums text-brand-700">
                  {formatVND(day.estimatedCostVnd ?? 0)}
                </span>
              </div>
            </header>

            {/* Danh sách hoạt động */}
            <div className="p-5">
              {count === 0 ? (
                <p className="py-6 text-center text-sm italic text-slate-400">
                  Lịch trình ngày này đang trống.
                </p>
              ) : (
                <ol className="relative ml-1 border-l border-slate-200">
                  {items.map((item, index) => (
                    <ActivityRow
                      key={item.id ?? `${day.dayIndex}-${index}`}
                      item={item}
                    />
                  ))}
                </ol>
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}

function ActivityRow({
  item,
}: {
  item: Activity;
}) {
  const style = TYPE_STYLE[item.type] ?? DEFAULT_TYPE_STYLE;
  const Icon = activityIcon[item.type] ?? IconPin;
  const cost = item.costVnd ?? 0;

  return (
    <li className="relative pb-6 pl-7 last:pb-0">
      {/* Mốc trên timeline */}
      <span
        className={`absolute -left-[13px] top-1 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-white text-slate-500 ring-1 ring-slate-200`}
        aria-hidden="true"
      >
        <Icon size={13} />
      </span>      <div className="rounded-xl border border-slate-200 bg-white p-4 transition-all hover:border-brand-200 hover:shadow-card">
        {/* Dòng đầu: giờ + tên + giá */}
        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1.5">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            {item.time && (
              <time className="shrink-0 rounded-md bg-slate-900 px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-white">
                {item.time}
              </time>
            )}
            <h4 className="truncate text-[15px] font-semibold text-slate-900">
              {item.title}
            </h4>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <span
              className={`hidden rounded-full border px-2 py-0.5 text-[11px] font-medium sm:inline ${style.chip}`}
            >
              {style.label}
            </span>
            {item.costIncludedInAccommodation ? (
              <span className="text-[11px] font-medium text-violet-600">
                Đã tính ở lưu trú
              </span>
            ) : cost > 0 ? (
              <span className="text-sm font-semibold tabular-nums text-slate-700">
                {formatVND(cost)}
              </span>
            ) : (
              <span className="text-xs font-medium text-emerald-600">Miễn phí</span>
            )}
          </div>
        </div>

        {/* Mô tả */}
        {item.description && (
          <p className="mt-2 text-[13px] leading-relaxed text-slate-600">
            {item.description}
          </p>
        )}

        {/* Ghi chú / nguồn lấp chỗ */}
        {(item.filledByFallback || (item.description && cost === 0)) && (
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-100 pt-2.5 text-[11px] text-slate-400">
            {item.filledByFallback && (
              <span className="flex items-center gap-1 text-amber-600">
                <IconSparkles size={12} />
                Backend tự lấp chỗ trống do LLM bỏ sót
              </span>
            )}
            {cost === 0 && !item.costIncludedInAccommodation && <span>Không phát sinh chi phí</span>}
          </div>
        )}
      </div>
    </li>
  );
}

/** Tổng chi phí các ngày — dùng cho header của trang kết quả. */
export function sumDaysCost(days?: DayPlan[]): number {
  if (!days) return 0;
  return days.reduce((s, d) => s + (d.estimatedCostVnd ?? 0), 0);
}

/** Đếm tổng số hoạt động. */
export function countActivities(days?: DayPlan[]): number {
  if (!days) return 0;
  return days.reduce((s, d) => s + (d.items?.length ?? 0), 0);
}
