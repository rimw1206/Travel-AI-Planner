import { useState, useEffect, useMemo, useRef } from "react";
import Link from "next/link";
import type {
  Activity,
  DayPlan,
  ActivityType,
  Place,
  RouteSegment,
  PendingScheduleChange,
} from "../lib/types";
import {
  recalculateActivityTimes,
  parseTimeInterval,
  calcDayRoute,
  evaluateIntraDayMove,
  evaluateCrossDayMove,
  normalizePlaceName,
  getPlaceDiscoverUrl,
} from "../lib/routeUtils";
import ScheduleChangeConfirmModal from "./ScheduleChangeConfirmModal";
import { formatVND } from "../lib/format";
import { apiFetch } from "../lib/auth";
import { confirmModal } from "./AppDialog";
import {
  activityIcon,
  IconClock,
  IconPin,
  IconMap,
  IconEdit,
  IconTrash,
  IconPlus,
  IconCheck,
  IconAlert,
  IconGripVertical,
  IconChevronUp,
  IconChevronDown,
  IconCompass,
} from "./Icons";
import TimeRangeSelect from "./TimeRangeSelect";
import MapLocationPickerModal from "./MapLocationPickerModal";

export type { Activity, DayPlan };

export interface HighlightTarget {
  id?: string;
  placeId?: string;
  title?: string;
  dayIndex?: number;
  activityIndex?: number;
}

export interface ItineraryTimelineProps {
  days?: DayPlan[];
  city?: string;
  highlightedActivity?: HighlightTarget | null;
  onUpdateActivity?: (dayIndex: number, activityIndex: number, updated: Activity) => void;
  onDeleteActivity?: (dayIndex: number, activityIndex: number) => void;
  onDeleteDay?: (dayIndex: number) => void;
  onAddActivity?: (dayIndex: number, newActivity: Activity) => void;
  onReorderActivities?: (dayIndex: number, newItems: Activity[]) => void;
  /** Di chuyển một hoạt động sang ngày khác */
  onMoveActivityToDay?: (fromDayIndex: number, fromIndex: number, toDayIndex: number, toIndex: number) => void;
}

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
    label: "Hoạt động / Cá nhân",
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
 * Timeline hành trình theo ngày có hỗ trợ tương tác chỉnh sửa địa điểm, thời gian và giá.
 * Tự động tải danh sách địa điểm theo thành phố từ cơ sở dữ liệu.
 */
export default function ItineraryTimeline({
  days,
  city,
  highlightedActivity,
  onUpdateActivity,
  onDeleteActivity,
  onDeleteDay,
  onAddActivity,
  onReorderActivities,
  onMoveActivityToDay,
}: ItineraryTimelineProps) {
  const [draggedItem, setDraggedItem] = useState<{ dayIndex: number; index: number } | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<{ dayIndex: number; index: number } | null>(null);
  /** dayIndex đang được hover trong cross-day drag */
  const [crossDayOver, setCrossDayOver] = useState<number | null>(null);
  /** Set các dayIndex vừa được recalc route để flash badge */
  const [routeFlash, setRouteFlash] = useState<Set<number>>(new Set());
  const [addingDayIndex, setAddingDayIndex] = useState<number | null>(null);
  const [places, setPlaces] = useState<Place[]>([]);
  const [loadingPlaces, setLoadingPlaces] = useState(false);
  /** Trạng thái lưu thao tác kéo thả đang chờ xác nhận nếu phát hiện bất hợp lý */
  const [pendingChange, setPendingChange] = useState<PendingScheduleChange | null>(null);

  /** Flash badge "Đã cập nhật tuyến đường" trong N ms */
  const flashRoute = (dayIndices: number[], ms = 2500) => {
    setRouteFlash(new Set(dayIndices));
    setTimeout(() => setRouteFlash(new Set()), ms);
  };

  // Tự động tải danh sách địa điểm từ DB theo thành phố
  useEffect(() => {
    if (!city) {
      setPlaces([]);
      return;
    }
    let cancelled = false;
    setLoadingPlaces(true);
    apiFetch<{ data: Place[] }>(
      `/destinations?city=${encodeURIComponent(city)}&limit=150&sort=-rating`
    )
      .then((res) => {
        if (!cancelled && res?.data) {
          setPlaces(res.data);
        }
      })
      .catch((err) => {
        console.warn("Không tải được danh sách địa điểm theo thành phố:", city, err);
      })
      .finally(() => {
        if (!cancelled) setLoadingPlaces(false);
      });

    return () => {
      cancelled = true;
    };
  }, [city]);

  const handleMoveActivity = (dayIndex: number, fromIndex: number, toIndex: number) => {
    if (!days || !onReorderActivities || fromIndex === toIndex) return;
    const targetDay = days.find((d) => d.dayIndex === dayIndex);
    if (!targetDay || !targetDay.items) return;
    if (toIndex < 0 || toIndex >= targetDay.items.length) return;

    const newItems = [...targetDay.items];
    const [moved] = newItems.splice(fromIndex, 1);
    newItems.splice(toIndex, 0, moved);
    // Tự động tính toán lại thời gian thích hợp theo thứ tự mới
    const timedItems = recalculateActivityTimes(newItems);

    // Tính toán lộ trình mới và đánh giá tính hợp lý
    const oldRoute = targetDay.route ?? calcDayRoute(targetDay.items);
    const newRoute = calcDayRoute(timedItems);
    const issues = evaluateIntraDayMove({
      day: targetDay,
      fromIndex,
      toIndex,
      timedItems,
      oldRoute,
      newRoute,
    });

    if (issues.length > 0) {
      setPendingChange({
        type: "intra-day",
        activityTitle: moved.title,
        dayIndex,
        fromIndex,
        toIndex,
        oldDistanceKm: oldRoute.totalDistanceKm,
        newDistanceKm: newRoute.totalDistanceKm,
        oldTravelMinutes: oldRoute.estimatedTravelMinutes,
        newTravelMinutes: newRoute.estimatedTravelMinutes,
        timedItems,
        issues,
      });
      return;
    }

    // Nếu hoàn toàn hợp lý, áp dụng ngay
    onReorderActivities(dayIndex, timedItems);
    flashRoute([dayIndex]);
  };

  const handleCrossDayMove = (
    fromDayIndex: number,
    fromIndex: number,
    toDayIndex: number,
    toIndex: number
  ) => {
    if (!days || !onMoveActivityToDay) return;
    const fromDay = days.find((d) => d.dayIndex === fromDayIndex);
    const toDay = days.find((d) => d.dayIndex === toDayIndex);
    if (!fromDay || !toDay) return;

    const moved = fromDay.items?.[fromIndex];
    if (!moved) return;

    const sourceItems = fromDay.items.filter((_, i) => i !== fromIndex);
    const targetItems = [...(toDay.items || [])];
    const safeIndex = Math.min(toIndex, targetItems.length);
    targetItems.splice(safeIndex, 0, moved);

    const timedSourceItems = recalculateActivityTimes(sourceItems);
    const timedTargetItems = recalculateActivityTimes(targetItems);

    const oldFromRoute = fromDay.route ?? calcDayRoute(fromDay.items);
    const oldToRoute = toDay.route ?? calcDayRoute(toDay.items || []);
    const newFromRoute = calcDayRoute(timedSourceItems);
    const newToRoute = calcDayRoute(timedTargetItems);

    const issues = evaluateCrossDayMove({
      fromDay,
      toDay,
      fromIndex,
      toIndex: safeIndex,
      timedSourceItems,
      timedTargetItems,
      oldFromRoute,
      oldToRoute,
      newFromRoute,
      newToRoute,
      places,
    });

    if (issues.length > 0) {
      setPendingChange({
        type: "cross-day",
        activityTitle: moved.title,
        dayIndex: toDayIndex,
        fromDayIndex,
        toDayIndex,
        fromIndex,
        toIndex: safeIndex,
        oldDistanceKm: oldToRoute.totalDistanceKm,
        newDistanceKm: newToRoute.totalDistanceKm,
        oldTravelMinutes: oldToRoute.estimatedTravelMinutes,
        newTravelMinutes: newToRoute.estimatedTravelMinutes,
        issues,
      });
      return;
    }

    // Nếu hoàn toàn hợp lý, áp dụng ngay
    onMoveActivityToDay(fromDayIndex, fromIndex, toDayIndex, safeIndex);
    flashRoute([fromDayIndex, toDayIndex]);
  };

  if (!days || days.length === 0) {
    return (
      <div className="card flex flex-col items-center justify-center gap-2 px-6 py-14 text-center">
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-500">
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
      {/* Thông tin tải dữ liệu địa điểm từ Database */}
      {city && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-brand-200 bg-brand-50/70 px-4 py-2.5 text-xs text-brand-900 shadow-2xs">
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-600 text-white font-bold text-[11px]">
              📍
            </span>
            <span>
              Điểm đến: <strong className="text-brand-950 font-bold">{city}</strong> ·{" "}
              {loadingPlaces ? (
                <span className="text-brand-600 animate-pulse font-medium">Đang tải danh sách địa điểm từ CSDL...</span>
              ) : (
                <span>
                  Đã nạp tự động <strong className="text-brand-950 font-bold">{places.length}</strong> địa điểm từ cơ sở dữ liệu
                </span>
              )}
            </span>
          </div>
          <span className="text-[11px] text-slate-500">
            Khi sửa hoặc thêm hoạt động, danh sách địa điểm sẽ tự động gợi ý
          </span>
        </div>
      )}

      {days.map((day) => {
        const items = day.items ?? [];
        const count = items.length;

        return (
          <article
            key={day.dayIndex}
            className={`card overflow-hidden transition-all ${
              crossDayOver === day.dayIndex && draggedItem?.dayIndex !== day.dayIndex
                ? "ring-2 ring-brand-400 shadow-lg"
                : ""
            }`}
            aria-labelledby={`day-${day.dayIndex}`}
            onDragOver={(e) => {
              if (draggedItem && draggedItem.dayIndex !== day.dayIndex) {
                e.preventDefault();
                setCrossDayOver(day.dayIndex);
              }
            }}
            onDragLeave={(e) => {
              // Chỉ clear khi rời hẳn khỏi article (không phải rời sang con)
              if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                setCrossDayOver(null);
              }
            }}
            onDrop={(e) => {
              e.preventDefault();
              // Bỏ qua nếu sự kiện drop diễn ra trên phần tử con (ActivityRow hoặc drop zone con đã xử lý)
              if (e.target !== e.currentTarget && (e.target as HTMLElement).closest?.("li")) {
                return;
              }
              if (draggedItem && draggedItem.dayIndex !== day.dayIndex && onMoveActivityToDay) {
                // Drop vào cuối ngày (không drop vào item cụ thể)
                const targetItems = day.items ?? [];
                handleCrossDayMove(draggedItem.dayIndex, draggedItem.index, day.dayIndex, targetItems.length);
              }
              setDraggedItem(null);
              setDragOverIndex(null);
              setCrossDayOver(null);
            }}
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
                    <p className="text-xs text-slate-500">
                      {day.theme}
                      {day.pacingSummary && (
                        <span className="italic text-slate-400 ml-1.5 font-normal">
                          · {day.pacingSummary}
                        </span>
                      )}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {day.route && (day.route.totalDistanceKm > 0 || day.route.hasMissingCoords) && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {day.route.totalDistanceKm > 0 && (
                      <span
                        title="Ước tính khoảng cách đường bộ thực tế (hệ số uốn lượn 1.35x) & tốc độ giao thông"
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition-all duration-500 ${
                          routeFlash.has(day.dayIndex)
                            ? "border-emerald-300 bg-emerald-50 text-emerald-700 scale-105"
                            : "border-sky-200 bg-sky-50 text-sky-700"
                        }`}
                      >
                        {routeFlash.has(day.dayIndex) ? "🔄" : "🚗"}{" "}
                        <span className="font-semibold text-slate-800">Ước tính:</span> ~{day.route.totalDistanceKm} km (~{day.route.estimatedTravelMinutes}p)
                        {day.route.byVehicle?.bike && (
                          <span className="text-sky-700 text-[11px] font-normal" title="Thời gian nếu đi xe máy">
                            · 🛵 ~{day.route.byVehicle.bike.estimatedMinutes}p
                          </span>
                        )}
                        {routeFlash.has(day.dayIndex) && (
                          <span className="ml-1 font-semibold text-emerald-700">· ✨ Đã cập nhật tuyến & thời gian</span>
                        )}
                      </span>
                    )}
                    {day.route.hasMissingCoords && (
                      <span
                        title={day.route.warning || "Một số địa điểm chưa có toạ độ GPS nên chưa thể tính khoảng cách"}
                        className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800"
                      >
                        ⚠️ {day.route.missingCoordsLegs} chặng thiếu toạ độ
                      </span>
                    )}
                  </div>
                )}
                <span className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-500">
                  {count} hoạt động
                </span>
                <span className="rounded-full border border-brand-100 bg-brand-50 px-2.5 py-1 text-xs font-semibold tabular-nums text-brand-700">
                  {formatVND(day.estimatedCostVnd ?? 0)}
                </span>
                {onDeleteDay && (days.length > 1) && (
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await confirmModal({
                        title: `Xóa Ngày ${day.dayIndex}`,
                        message: `Toàn bộ ${count} hoạt động trong Ngày ${day.dayIndex} sẽ bị xóa và các ngày sau sẽ tự động dồn lên. Bạn có chắc chắn muốn xóa không?`,
                        type: "danger",
                        confirmText: "Xóa ngày này",
                        cancelText: "Hủy bỏ",
                      });
                      if (ok) {
                        onDeleteDay(day.dayIndex);
                      }
                    }}
                    title={`Xóa Ngày ${day.dayIndex} khỏi lịch trình`}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-500 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600 transition-colors shadow-2xs"
                  >
                    <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M3 6h18m-2 0v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6m3 0V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
                    </svg>
                    Xóa ngày
                  </button>
                )}
              </div>
            </header>

            {/* Danh sách hoạt động */}
            <div className="p-5">
              {day.route?.hasMissingCoords && count > 0 && (
                <div className="mb-4 flex items-center gap-2 rounded-lg border border-amber-200/80 bg-amber-50/70 px-3.5 py-2 text-xs text-amber-800">
                  <span className="text-sm">⚠️</span>
                  <div>
                    <strong>Lưu ý lộ trình:</strong> Có <strong>{day.route.missingCoordsLegs}</strong> chặng thiếu dữ liệu toạ độ GPS.
                    Khoảng cách ({day.route.totalDistanceKm} km) và thời gian (~{day.route.estimatedTravelMinutes} phút) là <em>ước tính tối thiểu</em> cho các chặng đã xác định vị trí.
                  </div>
                </div>
              )}
              {count === 0 ? (
                <div
                  onDragOver={(e) => {
                    if (draggedItem && draggedItem.dayIndex !== day.dayIndex) {
                      e.preventDefault();
                      e.stopPropagation();
                      setCrossDayOver(day.dayIndex);
                    }
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (draggedItem && draggedItem.dayIndex !== day.dayIndex) {
                      handleCrossDayMove(draggedItem.dayIndex, draggedItem.index, day.dayIndex, 0);
                    }
                    setDraggedItem(null);
                    setDragOverIndex(null);
                    setCrossDayOver(null);
                  }}
                  className={`rounded-xl border-2 border-dashed py-8 text-center text-sm transition-all ${
                    crossDayOver === day.dayIndex && draggedItem?.dayIndex !== day.dayIndex
                      ? "border-brand-400 bg-brand-50 text-brand-700 font-medium"
                      : "border-slate-200 text-slate-400 italic"
                  }`}
                >
                  {crossDayOver === day.dayIndex && draggedItem?.dayIndex !== day.dayIndex
                    ? "✅ Thả vào đây để chuyển sang Ngày " + day.dayIndex
                    : "Lịch trình ngày này đang trống."}
                </div>
              ) : (
                <ol className="relative ml-1 border-l border-slate-200">
                  {items.map((item, index) => {
                    const isDragging =
                      draggedItem?.dayIndex === day.dayIndex && draggedItem?.index === index;
                    const isDragOver =
                      dragOverIndex?.dayIndex === day.dayIndex && dragOverIndex?.index === index;

                    // Xác định xem hoạt động này có đang được chọn/can thiệp bởi AI hoặc user hay không
                    let isHighlighted = false;
                    if (highlightedActivity) {
                      if (highlightedActivity.id && item.id && String(highlightedActivity.id) === String(item.id)) {
                        isHighlighted = true;
                      } else if (highlightedActivity.placeId && item.placeId && String(highlightedActivity.placeId) === String(item.placeId)) {
                        isHighlighted = true;
                      } else if (highlightedActivity.dayIndex !== undefined && highlightedActivity.dayIndex === day.dayIndex) {
                        if (highlightedActivity.activityIndex !== undefined && highlightedActivity.activityIndex === index) {
                          isHighlighted = true;
                        } else if (highlightedActivity.title && normalizePlaceName(highlightedActivity.title) === normalizePlaceName(item.title)) {
                          isHighlighted = true;
                        } else if (
                          highlightedActivity.title && (
                            normalizePlaceName(item.title).includes(normalizePlaceName(highlightedActivity.title)) ||
                            normalizePlaceName(highlightedActivity.title).includes(normalizePlaceName(item.title))
                          )
                        ) {
                          isHighlighted = true;
                        }
                      } else if (highlightedActivity.title && (
                        normalizePlaceName(item.title) === normalizePlaceName(highlightedActivity.title) ||
                        normalizePlaceName(item.title).includes(normalizePlaceName(highlightedActivity.title))
                      )) {
                        isHighlighted = true;
                      }
                    }

                    return (
                      <ActivityRow
                        key={item.id ?? `${day.dayIndex}-${index}`}
                        item={item}
                        dayIndex={day.dayIndex}
                        activityIndex={index}
                        totalActivities={items.length}
                        places={places}
                        city={city}
                        days={days}
                        nextLeg={index < items.length - 1 ? day.route?.segments?.[index] : undefined}
                        onUpdateActivity={onUpdateActivity}
                        onDeleteActivity={onDeleteActivity}
                        isHighlighted={isHighlighted}
                        onReorder={
                          onReorderActivities
                            ? (from, to) => handleMoveActivity(day.dayIndex, from, to)
                            : undefined
                        }
                        isDragging={isDragging}
                        isDragOver={isDragOver}
                        onDragStart={() => setDraggedItem({ dayIndex: day.dayIndex, index })}
                        onDragOver={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          if (draggedItem?.dayIndex === day.dayIndex && dragOverIndex?.index !== index) {
                            setDragOverIndex({ dayIndex: day.dayIndex, index });
                          } else if (draggedItem && draggedItem.dayIndex !== day.dayIndex) {
                            // Cross-day: highlight ngày đích
                            setCrossDayOver(day.dayIndex);
                            setDragOverIndex({ dayIndex: day.dayIndex, index });
                          }
                        }}
                        onDragLeave={(e) => {
                          e.stopPropagation();
                          if (dragOverIndex?.dayIndex === day.dayIndex && dragOverIndex?.index === index) {
                            setDragOverIndex(null);
                          }
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          if (draggedItem) {
                            if (draggedItem.dayIndex === day.dayIndex) {
                              // Intra-day reorder
                              handleMoveActivity(day.dayIndex, draggedItem.index, index);
                            } else if (onMoveActivityToDay) {
                              // Cross-day: chuyển sang ngày khác tại vị trí index
                              handleCrossDayMove(draggedItem.dayIndex, draggedItem.index, day.dayIndex, index);
                            }
                          }
                          setDraggedItem(null);
                          setDragOverIndex(null);
                          setCrossDayOver(null);
                        }}
                        onDragEnd={() => {
                          setDraggedItem(null);
                          setDragOverIndex(null);
                          setCrossDayOver(null);
                        }}
                      />
                    );
                  })}

                  {/* Thẻ hiển thị khi AI đang đề xuất THÊM MỚI một địa điểm vào ngày này */}
                  {highlightedActivity &&
                    highlightedActivity.dayIndex === day.dayIndex &&
                    !items.some(
                      (it) =>
                        (highlightedActivity.id && it.id === highlightedActivity.id) ||
                        (highlightedActivity.placeId && it.placeId === highlightedActivity.placeId) ||
                        (highlightedActivity.title &&
                          normalizePlaceName(it.title).includes(normalizePlaceName(highlightedActivity.title)))
                    ) && (
                      <li className="relative pl-6 animate-pulse">
                        <span className="absolute -left-[13px] top-3.5 flex h-6 w-6 items-center justify-center rounded-full border-2 border-amber-400 bg-amber-400 text-amber-950 ring-4 ring-amber-300/60 shadow-md scale-110 z-10 text-xs">
                          ✨
                        </span>
                        <div className="rounded-2xl p-4 bg-amber-50/95 border-2 border-dashed border-amber-400 shadow-lg shadow-amber-500/10 ring-4 ring-amber-300/35">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold text-amber-900 uppercase tracking-wider bg-amber-200/90 px-2 py-0.5 rounded-md">
                              AI Đề xuất thêm mới
                            </span>
                            <span className="text-xs text-amber-800 font-medium">Đang chờ bạn xác nhận bên chat</span>
                          </div>
                          <div className="text-sm font-bold text-amber-950 mt-1.5 flex items-center gap-1.5">
                            📍 {highlightedActivity.title || "Địa điểm mới"}
                          </div>
                          <p className="text-xs text-amber-700 mt-0.5">
                            Hoạt động này sẽ được chèn vào lịch trình Ngày {day.dayIndex} sau khi bạn đồng ý.
                          </p>
                        </div>
                      </li>
                    )}
                </ol>
              )}

              {/* Drop zone ở cuối ngày khi đang cross-day drag */}
              {draggedItem && draggedItem.dayIndex !== day.dayIndex && onMoveActivityToDay && count > 0 && (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setCrossDayOver(day.dayIndex);
                    setDragOverIndex(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (draggedItem && draggedItem.dayIndex !== day.dayIndex) {
                      const targetItems = day.items ?? [];
                      handleCrossDayMove(draggedItem.dayIndex, draggedItem.index, day.dayIndex, targetItems.length);
                    }
                    setDraggedItem(null);
                    setDragOverIndex(null);
                    setCrossDayOver(null);
                  }}
                  className={`mt-3 rounded-lg border-2 border-dashed py-3 text-center text-xs font-medium transition-all ${
                    crossDayOver === day.dayIndex
                      ? "border-brand-400 bg-brand-50 text-brand-700"
                      : "border-slate-200 text-slate-400"
                  }`}
                >
                  {crossDayOver === day.dayIndex
                    ? "✅ Thả vào đây để chuyển sang cuối Ngày " + day.dayIndex
                    : "← Thả vào đây để chuyển sang Ngày " + day.dayIndex}
                </div>
              )}

              {/* Khu vực thêm hoạt động mới */}
              {onAddActivity && (
                <div className="mt-4 pt-3 border-t border-slate-100">
                  {addingDayIndex === day.dayIndex ? (
                    <AddActivityForm
                      dayIndex={day.dayIndex}
                      places={places}
                      city={city}
                      days={days}
                      onSave={(newAct) => {
                        onAddActivity(day.dayIndex, newAct);
                        setAddingDayIndex(null);
                      }}
                      onCancel={() => setAddingDayIndex(null)}
                    />
                  ) : (
                    <button
                      onClick={() => setAddingDayIndex(day.dayIndex)}
                      className="flex items-center gap-1.5 rounded-lg border border-dashed border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-600 hover:border-brand-400 hover:bg-brand-50/50 hover:text-brand-700 transition-colors w-full justify-center"
                    >
                      <IconPlus size={14} />
                      Thêm điểm đến / hoạt động vào Ngày {day.dayIndex}
                    </button>
                  )}
                </div>
              )}
            </div>
          </article>
        );
      })}

      {/* Modal xác nhận khi phát hiện thao tác kéo thả gây bất hợp lý */}
      {pendingChange && (
        <ScheduleChangeConfirmModal
          pendingChange={pendingChange}
          onConfirm={() => {
            if (
              pendingChange.type === "intra-day" &&
              pendingChange.timedItems &&
              onReorderActivities
            ) {
              onReorderActivities(pendingChange.dayIndex, pendingChange.timedItems);
              flashRoute([pendingChange.dayIndex]);
            } else if (
              pendingChange.type === "cross-day" &&
              pendingChange.fromDayIndex != null &&
              pendingChange.toDayIndex != null &&
              onMoveActivityToDay
            ) {
              onMoveActivityToDay(
                pendingChange.fromDayIndex,
                pendingChange.fromIndex,
                pendingChange.toDayIndex,
                pendingChange.toIndex
              );
              flashRoute([pendingChange.fromDayIndex, pendingChange.toDayIndex]);
            }
            setPendingChange(null);
          }}
          onCancel={() => {
            setPendingChange(null);
          }}
        />
      )}
    </div>
  );
}

export { normalizePlaceName };

export interface DuplicateMatch {
  dayIndex: number;
  activityIndex: number;
  title: string;
  time?: string;
  matchType: "place_id" | "name";
}

/**
 * Kiểm tra xem một hoạt động hoặc địa điểm có phải là nơi lưu trú (khách sạn, homestay, resort) hay không.
 * Nơi lưu trú KHÔNG tính trùng lặp vì du khách có thể ở lại nhiều ngày trong cùng một chuyến đi.
 */
export function isHotelActivity(
  act: { type?: ActivityType; costIncludedInAccommodation?: boolean; placeId?: string | null },
  places?: Place[]
): boolean {
  if (act.type === "HOTEL" || Boolean(act.costIncludedInAccommodation)) {
    return true;
  }
  if (act.placeId && places) {
    const p = places.find((pl) => pl.id === act.placeId);
    if (p && p.category === "HOTEL") {
      return true;
    }
  }
  return false;
}

/**
 * Kiểm tra xem địa điểm đang chỉnh sửa hoặc thêm mới có bị trùng với các địa điểm khác
 * trong lịch trình hay không. (Loại trừ các địa điểm lưu trú)
 */
export function findDuplicateActivities({
  days,
  targetPlaceId,
  targetTitle,
  targetType,
  excludeDayIndex,
  excludeActivityIndex,
  places,
}: {
  days?: DayPlan[];
  targetPlaceId?: string | null;
  targetTitle: string;
  targetType?: ActivityType;
  excludeDayIndex?: number;
  excludeActivityIndex?: number;
  places?: Place[];
}): DuplicateMatch[] {
  if (!days || days.length === 0) return [];

  // Địa điểm lưu trú (HOTEL) không tính là trùng lặp
  if (targetType === "HOTEL") return [];
  const targetPlaceObj = targetPlaceId && places ? places.find((p) => p.id === targetPlaceId) : null;
  if (targetPlaceObj?.category === "HOTEL") return [];

  const normTarget = normalizePlaceName(targetTitle);
  const normTargetPlaceName = targetPlaceObj ? normalizePlaceName(targetPlaceObj.name) : "";

  // Nếu cả title và placeId đều rỗng thì không có gì để kiểm tra
  if (!normTarget && !targetPlaceId && !normTargetPlaceName) return [];

  const duplicates: DuplicateMatch[] = [];
  const visitedKeys = new Set<string>();

  days.forEach((day) => {
    (day.items || []).forEach((act, actIdx) => {
      // Bỏ qua chính hoạt động đang chỉnh sửa
      if (
        excludeDayIndex !== undefined &&
        excludeActivityIndex !== undefined &&
        day.dayIndex === excludeDayIndex &&
        actIdx === excludeActivityIndex
      ) {
        return;
      }

      // Địa điểm lưu trú (khách sạn/nghỉ dưỡng) KHÔNG tính trùng lặp
      if (isHotelActivity(act, places)) {
        return;
      }

      const key = `${day.dayIndex}-${actIdx}`;
      if (visitedKeys.has(key)) return;

      // 1. So khớp theo placeId từ cơ sở dữ liệu
      if (targetPlaceId && act.placeId && targetPlaceId === act.placeId) {
        visitedKeys.add(key);
        duplicates.push({
          dayIndex: day.dayIndex,
          activityIndex: actIdx,
          title: act.title,
          time: act.time,
          matchType: "place_id",
        });
        return;
      }

      // 2. So khớp theo tên chuẩn hóa của hoạt động
      const normActTitle = normalizePlaceName(act.title);
      const isExactNameMatch =
        (normTarget && normActTitle && normTarget === normActTitle) ||
        (normTargetPlaceName && normActTitle && normTargetPlaceName === normActTitle);

      if (isExactNameMatch) {
        visitedKeys.add(key);
        duplicates.push({
          dayIndex: day.dayIndex,
          activityIndex: actIdx,
          title: act.title,
          time: act.time,
          matchType: "name",
        });
        return;
      }

      // 3. Nếu hoạt động đã có trong lịch trình liên kết với CSDL, so khớp với tên gốc trong CSDL
      if (act.placeId && places) {
        const existingPlaceObj = places.find((p) => p.id === act.placeId);
        if (existingPlaceObj) {
          const normExistingPlaceName = normalizePlaceName(existingPlaceObj.name);
          if (
            (normTarget && normTarget === normExistingPlaceName) ||
            (normTargetPlaceName && normTargetPlaceName === normExistingPlaceName)
          ) {
            visitedKeys.add(key);
            duplicates.push({
              dayIndex: day.dayIndex,
              activityIndex: actIdx,
              title: act.title,
              time: act.time,
              matchType: "name",
            });
            return;
          }
        }
      }

      // 4. So khớp bao hàm nếu chuỗi đủ dài (từ 6 ký tự trở lên)
      if (normTarget.length >= 6 && normActTitle.length >= 6) {
        if (normTarget.includes(normActTitle) || normActTitle.includes(normTarget)) {
          visitedKeys.add(key);
          duplicates.push({
            dayIndex: day.dayIndex,
            activityIndex: actIdx,
            title: act.title,
            time: act.time,
            matchType: "name",
          });
          return;
        }
      }
    });
  });

  return duplicates;
}

function normalizeSearchText(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .trim();
}

/** Bộ chọn địa điểm có sẵn từ cơ sở dữ liệu — hỗ trợ gõ full-text để tìm kiếm nhanh */
function PlacePickerSelect({
  places,
  selectedPlaceId,
  city,
  onSelect,
  usedPlaceIds,
}: {
  places: Place[];
  selectedPlaceId?: string | null;
  city?: string;
  onSelect: (place: Place | null) => void;
  usedPlaceIds?: Set<string>;
}) {
  const [query, setQuery] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const selectedPlace = useMemo(
    () => (selectedPlaceId ? places.find((p) => p.id === selectedPlaceId) || null : null),
    [places, selectedPlaceId]
  );

  // Đồng bộ text hiển thị khi selectedPlaceId thay đổi từ bên ngoài
  useEffect(() => {
    if (selectedPlace) {
      setQuery(selectedPlace.name);
    }
  }, [selectedPlace?.id]);

  // Đóng dropdown khi click ra ngoài
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const filteredPlaces = useMemo(() => {
    const qNorm = normalizeSearchText(query);
    // Nếu query đang trùng chính xác tên địa điểm đang chọn thì vẫn hiện đủ danh sách khi mở dropdown
    if (!qNorm || (selectedPlace && qNorm === normalizeSearchText(selectedPlace.name))) {
      return places;
    }
    const tokens = qNorm.split(/\s+/).filter(Boolean);
    return places.filter((p) => {
      const haystack = normalizeSearchText(
        [p.name, p.address, p.description, ...(p.tags || [])].filter(Boolean).join(" ")
      );
      return tokens.every((tk) => haystack.includes(tk));
    });
  }, [places, query, selectedPlace]);

  if (!places || places.length === 0) return null;

  const groups = [
    {
      key: "ATTRACTION",
      label: "🏛️ Điểm tham quan & Check-in",
      items: filteredPlaces.filter((p) => p.category === "ATTRACTION"),
    },
    {
      key: "RESTAURANT",
      label: "🍜 Quán ăn & Ẩm thực",
      items: filteredPlaces.filter((p) => p.category === "RESTAURANT"),
    },
    {
      key: "ACTIVITY",
      label: "🎯 Vui chơi & Trải nghiệm",
      items: filteredPlaces.filter((p) => p.category === "ACTIVITY"),
    },
    {
      key: "HOTEL",
      label: "🏨 Khách sạn & Nghỉ dưỡng",
      items: filteredPlaces.filter((p) => p.category === "HOTEL"),
    },
  ].filter((g) => g.items.length > 0);

  return (
    <div
      ref={containerRef}
      className="sm:col-span-2 rounded-xl border border-brand-200 bg-brand-50/70 p-3 shadow-2xs relative"
    >
      <div className="flex items-center justify-between mb-1.5">
        <label className="text-[11px] font-bold text-brand-900 flex items-center gap-1.5">
          <IconPin size={13} className="text-brand-600" />
          Chọn hoặc tìm địa điểm từ CSDL ({city || "thành phố"}) — {places.length} điểm
        </label>
        {selectedPlaceId && (
          usedPlaceIds?.has(selectedPlaceId) ? (
            <span className="text-[11px] font-semibold text-amber-900 bg-amber-100/90 border border-amber-300 px-2 py-0.5 rounded-full flex items-center gap-1">
              ⚠️ Đã có trong lịch trình
            </span>
          ) : (
            <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-100/90 px-2 py-0.5 rounded-full">
              ✓ Đã liên kết CSDL
            </span>
          )
        )}
      </div>

      <div className="relative">
        <input
          type="text"
          value={query}
          onFocus={() => setIsOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setIsOpen(true);
            if (!e.target.value.trim() && selectedPlaceId) {
              onSelect(null);
            }
          }}
          placeholder={`Gõ tên địa điểm, món ăn hoặc từ khóa tại ${city || "đây"} để tìm...`}
          className="w-full rounded-lg border border-slate-300 bg-white pl-3 pr-16 py-1.5 text-xs text-slate-800 shadow-2xs focus:border-brand-500 focus:outline-none"
        />
        <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                onSelect(null);
                setIsOpen(true);
              }}
              title="Xóa tìm kiếm"
              className="rounded px-1.5 py-0.5 text-[11px] font-semibold text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              ✕
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsOpen((v) => !v)}
            title={isOpen ? "Thu gọn" : "Mở danh sách"}
            className="rounded px-1 py-0.5 text-[10px] text-slate-500 hover:bg-slate-100"
          >
            {isOpen ? "▲" : "▼"}
          </button>
        </div>

        {isOpen && (
          <div className="absolute left-0 right-0 z-30 mt-1 max-h-64 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg">
            {groups.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs text-slate-500">
                Không tìm thấy địa điểm khớp với &ldquo;{query}&rdquo;. Bạn vẫn có thể tự nhập tên bên dưới.
              </div>
            ) : (
              groups.map((grp) => (
                <div key={grp.key} className="border-b border-slate-100 last:border-b-0">
                  <div className="sticky top-0 bg-slate-50 px-3 py-1 text-[11px] font-bold text-slate-600">
                    {grp.label} ({grp.items.length})
                  </div>
                  {grp.items.map((p) => {
                    const isUsed = usedPlaceIds?.has(p.id);
                    const isSelected = p.id === selectedPlaceId;
                    const priceText =
                      p.category === "HOTEL"
                        ? p.avgPriceVnd
                          ? `${formatVND(p.avgPriceVnd)}/đêm`
                          : ""
                        : p.avgPriceVnd
                          ? formatVND(p.avgPriceVnd)
                          : "Miễn phí";

                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          onSelect(p);
                          setQuery(p.name);
                          setIsOpen(false);
                        }}
                        className={`w-full text-left px-3 py-2 text-xs flex items-start justify-between gap-2 transition-colors hover:bg-brand-50 ${
                          isSelected ? "bg-brand-50/80 font-semibold text-brand-900" : "text-slate-700"
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="truncate">
                            {isUsed && <span className="mr-1 text-amber-600">⚠️ [Đã có]</span>}
                            {p.name}
                          </div>
                          {p.address && (
                            <div className="truncate text-[10.5px] text-slate-400">
                              {p.address}
                            </div>
                          )}
                        </div>
                        {priceText && (
                          <span className="shrink-0 text-[11px] font-medium text-slate-500 tabular-nums">
                            {priceText}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              ))
            )}
          </div>
        )}
      </div>

      <p className="mt-1 text-[11px] text-slate-600">
        💡 Gõ từ khóa để tìm nhanh địa điểm trong CSDL, hoặc tự nhập tên, chi phí và ghi chú bên dưới theo ý muốn.
      </p>
    </div>
  );
}

function ActivityRow({
  item,
  dayIndex,
  activityIndex,
  totalActivities = 1,
  places,
  city,
  days,
  nextLeg,
  onUpdateActivity,
  onDeleteActivity,
  onReorder,
  isDragging,
  isDragOver,
  isHighlighted = false,
  onDragStart,
  onDragOver,
  onDragLeave,
  onDrop,
  onDragEnd,
}: {
  item: Activity;
  dayIndex: number;
  activityIndex: number;
  totalActivities?: number;
  places: Place[];
  city?: string;
  days?: DayPlan[];
  nextLeg?: RouteSegment;
  onUpdateActivity?: (dayIndex: number, activityIndex: number, updated: Activity) => void;
  onDeleteActivity?: (dayIndex: number, activityIndex: number) => void;
  onReorder?: (fromIndex: number, toIndex: number) => void;
  isDragging?: boolean;
  isDragOver?: boolean;
  isHighlighted?: boolean;
  onDragStart?: () => void;
  onDragOver?: (e: React.DragEvent) => void;
  onDragLeave?: (e: React.DragEvent) => void;
  onDrop?: (e: React.DragEvent) => void;
  onDragEnd?: () => void;
}) {
  const rowRef = useRef<HTMLLIElement>(null);

  // Cuộn mượt mà đưa hoạt động được chọn ra giữa màn hình (heading tới hoạt động)
  useEffect(() => {
    if (isHighlighted && rowRef.current) {
      rowRef.current.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }
  }, [isHighlighted]);

  const [isEditing, setIsEditing] = useState(false);
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(item.placeId || null);
  const [editTime, setEditTime] = useState(item.time || "");
  const [editTitle, setEditTitle] = useState(item.title || "");
  const [editType, setEditType] = useState<ActivityType>(item.type || "ACTIVITY");
  const [editCost, setEditCost] = useState<number>(item.costVnd || 0);
  const [editDescription, setEditDescription] = useState(item.description || "");
  const [editLat, setEditLat] = useState<number | null>(item.latitude ?? null);
  const [editLng, setEditLng] = useState<number | null>(item.longitude ?? null);
  const [isMapPickerOpen, setIsMapPickerOpen] = useState(false);

  const style = TYPE_STYLE[item.type] ?? DEFAULT_TYPE_STYLE;
  const Icon = activityIcon[item.type] ?? IconPin;
  const cost = item.costVnd ?? 0;
  const discoverUrl = useMemo(
    () => getPlaceDiscoverUrl(item, places, city),
    [item, places, city]
  );

  // Set các placeId đã được dùng ở các hoạt động khác (loại trừ hoạt động hiện tại và nơi lưu trú)
  const otherUsedPlaceIds = useMemo(() => {
    const set = new Set<string>();
    if (!days) return set;
    days.forEach((d) => {
      (d.items || []).forEach((act, actIdx) => {
        if (d.dayIndex === dayIndex && actIdx === activityIndex) return;
        if (isHotelActivity(act, places)) return;
        if (act.placeId) set.add(act.placeId);
      });
    });
    return set;
  }, [days, dayIndex, activityIndex, places]);

  // Tìm các hoạt động trùng lặp trong toàn bộ lịch trình khi đang chỉnh sửa (bỏ qua nếu là nơi lưu trú)
  const duplicateMatches = useMemo(() => {
    if (!isEditing) return [];
    if (editType === "HOTEL") return [];
    return findDuplicateActivities({
      days,
      targetPlaceId: selectedPlaceId,
      targetTitle: editTitle,
      targetType: editType,
      excludeDayIndex: dayIndex,
      excludeActivityIndex: activityIndex,
      places,
    });
  }, [isEditing, days, selectedPlaceId, editTitle, editType, dayIndex, activityIndex, places]);

  // Kiểm tra xem địa điểm này có trùng với bất kỳ hoạt động nào khác trong lịch trình không (khi xem bình thường, bỏ qua nơi lưu trú)
  const existingDuplicates = useMemo(() => {
    if (isHotelActivity(item, places)) return [];
    return findDuplicateActivities({
      days,
      targetPlaceId: item.placeId,
      targetTitle: item.title,
      targetType: item.type,
      excludeDayIndex: dayIndex,
      excludeActivityIndex: activityIndex,
      places,
    });
  }, [days, item, dayIndex, activityIndex, places]);

  // Kiểm tra trùng lặp hoặc phủ thời gian (Time Overlap) giữa các hoạt động trong cùng một ngày
  const overlappingActivities = useMemo(() => {
    if (isHotelActivity(item, places)) return [];
    const currentInterval = parseTimeInterval(item.time);
    if (!currentInterval) return [];
    const targetDay = days?.find((d) => d.dayIndex === dayIndex);
    if (!targetDay || !targetDay.items) return [];

    const overlaps: Array<{ title: string; time: string; fullCover: boolean }> = [];
    targetDay.items.forEach((other, otherIdx) => {
      if (otherIdx === activityIndex) return;
      if (isHotelActivity(other, places)) return;
      const otherInterval = parseTimeInterval(other.time);
      if (!otherInterval) return;

      // Điều kiện chồng lấn: max(startA, startB) < min(endA, endB)
      if (
        Math.max(currentInterval.startMin, otherInterval.startMin) <
        Math.min(currentInterval.endMin, otherInterval.endMin)
      ) {
        const fullCover =
          (currentInterval.startMin <= otherInterval.startMin && currentInterval.endMin >= otherInterval.endMin) ||
          (otherInterval.startMin <= currentInterval.startMin && otherInterval.endMin >= currentInterval.endMin);
        overlaps.push({
          title: other.title,
          time: other.time,
          fullCover,
        });
      }
    });
    return overlaps;
  }, [days, dayIndex, activityIndex, item.time, item.type, places]);

  const editOverlappingActivities = useMemo(() => {
    if (!isEditing || editType === "HOTEL") return [];
    const currentInterval = parseTimeInterval(editTime);
    if (!currentInterval) return [];
    const targetDay = days?.find((d) => d.dayIndex === dayIndex);
    if (!targetDay || !targetDay.items) return [];

    const overlaps: Array<{ title: string; time: string; fullCover: boolean }> = [];
    targetDay.items.forEach((other, otherIdx) => {
      if (otherIdx === activityIndex) return;
      if (isHotelActivity(other, places)) return;
      const otherInterval = parseTimeInterval(other.time);
      if (!otherInterval) return;

      if (
        Math.max(currentInterval.startMin, otherInterval.startMin) <
        Math.min(currentInterval.endMin, otherInterval.endMin)
      ) {
        overlaps.push({
          title: other.title,
          time: other.time,
          fullCover: currentInterval.startMin <= otherInterval.startMin && currentInterval.endMin >= otherInterval.endMin,
        });
      }
    });
    return overlaps;
  }, [isEditing, editType, editTime, days, dayIndex, activityIndex, places]);

  const handleSelectPlace = (place: Place | null) => {
    if (!place) {
      setSelectedPlaceId(null);
      return;
    }
    setSelectedPlaceId(place.id);
    setEditTitle(place.name);
    setEditType(place.category);
    setEditCost(place.avgPriceVnd || 0);
    setEditDescription(place.address || place.description || "");
    if (typeof place.latitude === "number" && typeof place.longitude === "number") {
      setEditLat(place.latitude);
      setEditLng(place.longitude);
    }
  };

  const handleSave = async () => {
    const trimmedTitle = editTitle.trim();
    if (!trimmedTitle) return;

    if (duplicateMatches.length > 0) {
      const daysStr = Array.from(new Set(duplicateMatches.map((d) => `Ngày ${d.dayIndex}`))).join(", ");
      const confirmed = await confirmModal({
        title: "Cảnh báo trùng lặp địa điểm",
        message: `Địa điểm "${trimmedTitle}" đã có trong lịch trình (${daysStr}).\n\nBạn có chắc chắn muốn lưu địa điểm này không?`,
        type: "warning",
        confirmText: "Vẫn lưu",
        cancelText: "Hủy bỏ",
      });
      if (!confirmed) {
        return;
      }
    }

    const selectedPlace = places.find((p) => p.id === selectedPlaceId);
    if (onUpdateActivity) {
      onUpdateActivity(dayIndex, activityIndex, {
        ...item,
        placeId: selectedPlaceId ?? item.placeId ?? null,
        time: editTime.trim(),
        title: trimmedTitle,
        type: editType,
        costVnd: Number(editCost) || 0,
        description: editDescription.trim() || undefined,
        latitude: editLat !== null ? editLat : (selectedPlace?.latitude ?? item.latitude ?? null),
        longitude: editLng !== null ? editLng : (selectedPlace?.longitude ?? item.longitude ?? null),
        avgDuration: (selectedPlace as any)?.avgDuration ?? item.avgDuration,
        openingHours: (selectedPlace as any)?.openingHours ?? item.openingHours,
      });
    }
    setIsEditing(false);
  };

  const handleDelete = async () => {
    const confirmed = await confirmModal({
      title: "Xóa hoạt động",
      message: `Bạn có chắc muốn xóa hoạt động "${item.title}" khỏi lịch trình?`,
      type: "danger",
      confirmText: "Xóa hoạt động",
      cancelText: "Giữ lại",
    });
    if (confirmed) {
      onDeleteActivity?.(dayIndex, activityIndex);
    }
  };

  if (isEditing) {
    return (
      <li className="relative pb-6 pl-7 last:pb-0">
        <span
          className="absolute -left-[13px] top-1 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-brand-600 text-white ring-1 ring-brand-300"
          aria-hidden="true"
        >
          <IconEdit size={12} />
        </span>
        <div className="rounded-xl border border-brand-300 bg-brand-50/40 p-4 shadow-sm animate-fade-up">
          <p className="text-xs font-bold uppercase tracking-wider text-brand-900 mb-3">
            Chỉnh sửa hoạt động
          </p>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {/* Bộ chọn địa điểm từ DB theo thành phố */}
            <PlacePickerSelect
              places={places}
              selectedPlaceId={selectedPlaceId}
              city={city}
              onSelect={handleSelectPlace}
              usedPlaceIds={otherUsedPlaceIds}
            />

            <div>
              <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                Thời gian (Chọn khung giờ / mốc giờ)
              </label>
              <TimeRangeSelect
                value={editTime}
                onChange={(val) => setEditTime(val)}
              />
              {editOverlappingActivities.length > 0 && (
                <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-amber-700">
                  <IconAlert size={12} className="text-amber-600 shrink-0" />
                  <span>Trùng khung giờ với: {editOverlappingActivities.map((o) => `"${o.title}" (${o.time})`).join(", ")}</span>
                </p>
              )}
            </div>

            <div>
              <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                Phân loại
              </label>
              <select
                value={editType}
                onChange={(e) => setEditType(e.target.value as ActivityType)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-brand-500 focus:outline-none"
              >
                <option value="RESTAURANT">🍜 Ăn uống (Ẩm thực, Quán nước)</option>
                <option value="ATTRACTION">🏛️ Tham quan (Điểm check-in, Di tích)</option>
                <option value="ACTIVITY">☕ Nghỉ ngơi / Hoạt động cá nhân (Tự do, dạo phố, ngủ trưa...)</option>
                <option value="HOTEL">🏨 Nơi lưu trú (Khách sạn, Homestay)</option>
                <option value="TRANSPORT">🚗 Di chuyển (Đón xe, tàu bay...)</option>
              </select>
            </div>

            {/* Gợi ý hoạt động cá nhân & nghỉ ngơi */}
            <div className="sm:col-span-2">
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] font-semibold text-slate-500">
                  💡 Gợi ý nhanh hoạt động cá nhân / nghỉ ngơi:
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { name: "Nghỉ ngơi tại phòng", type: "ACTIVITY", cost: 0 },
                  { name: "Tắm biển tự do", type: "ACTIVITY", cost: 0 },
                  { name: "Cà phê & thư giãn", type: "ACTIVITY", cost: 40000 },
                  { name: "Dạo phố & ngắm hoàng hôn", type: "ACTIVITY", cost: 0 },
                  { name: "Chuẩn bị hành lý & check-out", type: "ACTIVITY", cost: 0 },
                  { name: "Gặp bạn bè / việc cá nhân", type: "ACTIVITY", cost: 0 },
                ].map((sug) => (
                  <button
                    key={sug.name}
                    type="button"
                    onClick={() => {
                      setEditTitle(sug.name);
                      setEditType("ACTIVITY");
                      setEditCost(sug.cost);
                      setSelectedPlaceId(null);
                      setEditLat(null);
                      setEditLng(null);
                    }}
                    className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] text-slate-600 hover:border-brand-400 hover:bg-brand-50 hover:text-brand-700 transition-colors"
                  >
                    + {sug.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                Tên địa điểm / Hoạt động
              </label>
              <input
                type="text"
                value={editTitle}
                onChange={(e) => {
                  const val = e.target.value;
                  setEditTitle(val);
                  if (selectedPlaceId) {
                    const sel = places.find((p) => p.id === selectedPlaceId);
                    if (sel && sel.name !== val) {
                      setSelectedPlaceId(null);
                    }
                  }
                }}
                placeholder="VD: Quán Cơm Niêu Ba Miền, Nghỉ trưa tại phòng, Tắm biển tự do..."
                className={`w-full rounded-lg border bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:outline-none transition-colors ${
                  duplicateMatches.length > 0
                    ? "border-amber-400 focus:border-amber-500 ring-1 ring-amber-300"
                    : "border-slate-300 focus:border-brand-500"
                }`}
              />
            </div>

            {/* Chọn vị trí trực tiếp trên Maps */}
            <div className="sm:col-span-2 rounded-lg border border-slate-200 bg-white p-3 space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5">
                  <IconMap size={13} className="text-brand-600" /> Vị trí tọa độ trên bản đồ (Tùy chọn)
                </label>
                <button
                  type="button"
                  onClick={() => setIsMapPickerOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-brand-300 bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-700 hover:bg-brand-100 transition-colors shadow-2xs"
                >
                  <IconPin size={13} className="text-brand-600" />
                  {editLat && editLng ? "Đổi vị trí trên bản đồ" : "Chọn vị trí trực tiếp trên Maps"}
                </button>
              </div>

              {editLat && editLng ? (
                <div className="flex items-center justify-between rounded-md bg-emerald-50 border border-emerald-200 px-2.5 py-1.5 text-xs text-emerald-800">
                  <span className="flex items-center gap-1.5 font-medium">
                    <IconCheck size={13} className="text-emerald-600" />
                    Tọa độ GPS: <span className="font-mono font-bold">{editLat.toFixed(6)}, {editLng.toFixed(6)}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setEditLat(null);
                      setEditLng(null);
                    }}
                    className="text-[11px] font-semibold text-slate-500 hover:text-red-600 underline ml-2"
                  >
                    Xóa tọa độ
                  </button>
                </div>
              ) : (
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Nếu địa điểm là quán lạ hoặc chưa có trong CSDL, bạn có thể bấm <strong>&ldquo;Chọn vị trí trực tiếp trên Maps&rdquo;</strong> để ghim vị trí. Nếu chỉ là hoạt động nghỉ ngơi cá nhân, bạn có thể bỏ qua phần tọa độ này.
                </p>
              )}
            </div>

            <div className="sm:col-span-2">
              <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                Chi phí ước tính (VND)
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="number"
                  step={5000}
                  min={0}
                  value={editCost}
                  onChange={(e) => setEditCost(Math.max(0, Number(e.target.value) || 0))}
                  className="w-36 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:border-brand-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setEditCost(0)}
                  className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
                >
                  Miễn phí (0 ₫)
                </button>
                {[50000, 100000, 150000, 200000].map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setEditCost(val)}
                    className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
                  >
                    {val / 1000}k
                  </button>
                ))}
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                Mô tả / Ghi chú trải nghiệm
              </label>
              <input
                type="text"
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                placeholder="VD: Thưởng thức đặc sản vùng miền..."
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-brand-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Hộp cảnh báo trùng lặp địa điểm trực quan trong form sửa */}
          {duplicateMatches.length > 0 && (
            <div className="mt-3.5 rounded-xl border border-amber-300 bg-amber-50/95 p-3.5 text-amber-900 shadow-2xs animate-fade-up">
              <div className="flex items-start gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-500 text-white font-bold text-xs mt-0.5">
                  !
                </span>
                <div className="flex-1 space-y-1">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold text-amber-950 flex items-center gap-1.5">
                      <span>Cảnh báo: Trùng lặp địa điểm trong lịch trình</span>
                    </p>
                    <span className="rounded-full bg-amber-200/90 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                      Đã có {duplicateMatches.length} lần trong chuyến đi
                    </span>
                  </div>
                  <p className="text-[12px] text-amber-800 leading-relaxed">
                    Địa điểm <strong>&ldquo;{editTitle.trim() || "này"}&rdquo;</strong> đã xuất hiện trong lịch trình:
                  </p>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {duplicateMatches.map((dup, i) => (
                      <span
                        key={i}
                        className="inline-flex items-center gap-1 rounded-md bg-amber-100 border border-amber-300/80 px-2 py-0.5 text-[11px] font-medium text-amber-900"
                      >
                        📍 <strong>Ngày {dup.dayIndex}</strong>: {dup.title} {dup.time ? `(${dup.time})` : ""}
                      </span>
                    ))}
                  </div>
                  <p className="text-[11px] text-amber-800 italic pt-1">
                    💡 Bạn nên cân nhắc đổi sang địa điểm khác để tránh đi lặp lại cùng một điểm đến.
                  </p>
                </div>
              </div>
            </div>
          )}

          <div className="mt-3.5 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              Hủy
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700"
            >
              Lưu thay đổi
            </button>
          </div>

          <MapLocationPickerModal
            isOpen={isMapPickerOpen}
            onClose={() => setIsMapPickerOpen(false)}
            city={city}
            initialLat={editLat}
            initialLng={editLng}
            initialName={editTitle}
            onSelectLocation={(loc) => {
              setEditLat(loc.latitude);
              setEditLng(loc.longitude);
              if (!editTitle.trim() && loc.address) {
                setEditTitle(loc.address);
              }
            }}
          />
        </div>
      </li>
    );
  }

  return (
    <li
      ref={rowRef}
      id={`activity-row-${dayIndex}-${activityIndex}`}
      draggable={!!onReorder && !isEditing}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      onDragEnd={onDragEnd}
      className={`group relative pb-6 pl-7 last:pb-0 transition-all duration-300 ${
        isDragging ? "opacity-35" : "opacity-100"
      }`}
    >
      {/* Mốc trên timeline - chuyển sang vàng sáng khi được chọn */}
      <span
        className={`absolute -left-[13px] top-3.5 flex h-6 w-6 items-center justify-center rounded-full border-2 transition-all duration-500 ${
          isHighlighted
            ? "border-amber-400 bg-amber-400 text-amber-950 ring-4 ring-amber-300/60 shadow-md scale-110 z-10"
            : "border-white bg-white text-slate-500 ring-1 ring-slate-200"
        }`}
        aria-hidden="true"
      >
        <Icon size={13} />
      </span>

      <div
        className={`rounded-2xl p-4 transition-all duration-500 ${
          isHighlighted
            ? "bg-amber-50/95 border-2 border-amber-400/90 shadow-lg shadow-amber-500/15 ring-4 ring-amber-300/35"
            : "border border-slate-200/70 bg-white/90 hover:bg-slate-50/90 shadow-2xs"
        }`}
      >
        {/* Dòng đầu: giờ + tên + giá + nút action */}
        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1.5">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            {/* Grip handle kéo thả & nút lên/xuống */}
            {onReorder && (
              <div className="flex items-center gap-0.5 shrink-0 text-slate-400 group-hover:text-slate-600">
                <span
                  title="Kéo thả để sắp xếp lại thứ tự"
                  className="cursor-grab active:cursor-grabbing p-0.5 hover:bg-slate-100 rounded text-slate-400 hover:text-slate-700 transition-colors"
                >
                  <IconGripVertical size={14} />
                </span>
                <div className="hidden sm:flex flex-col gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button
                    type="button"
                    disabled={activityIndex === 0}
                    onClick={() => onReorder(activityIndex, activityIndex - 1)}
                    title="Di chuyển lên trước"
                    className="p-0.5 hover:bg-slate-100 rounded disabled:opacity-20 disabled:hover:bg-transparent"
                  >
                    <IconChevronUp size={10} />
                  </button>
                  <button
                    type="button"
                    disabled={activityIndex >= totalActivities - 1}
                    onClick={() => onReorder(activityIndex, activityIndex + 1)}
                    title="Di chuyển xuống sau"
                    className="p-0.5 hover:bg-slate-100 rounded disabled:opacity-20 disabled:hover:bg-transparent"
                  >
                    <IconChevronDown size={10} />
                  </button>
                </div>
              </div>
            )}

            {item.time && (
              <time className={`shrink-0 rounded-md px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums transition-colors ${
                isHighlighted ? "bg-amber-700 text-white" : "bg-slate-900 text-white"
              }`}>
                {item.time}
              </time>
            )}

            {isHighlighted && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-400 text-amber-950 font-bold px-2 py-0.5 text-[10.5px] shadow-xs shrink-0 animate-bounce">
                ✨ Đang chọn
              </span>
            )}

            <Link
              href={discoverUrl}
              target="_blank"
              rel="noopener noreferrer"
              draggable={false}
              onDragStart={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              title={`Khám phá chi tiết "${item.title}" (mở trang khám phá)`}
              className={`group/title inline-flex items-center gap-1.5 min-w-0 max-w-full text-[15px] font-semibold transition-colors ${
                isHighlighted ? "text-amber-950 font-bold" : "text-slate-900 hover:text-brand-600"
              }`}
            >
              <span className="truncate hover:underline underline-offset-2">{item.title}</span>
              <span className="opacity-0 group-hover/title:opacity-100 text-brand-500 text-xs transition-opacity shrink-0">
                ↗
              </span>
            </Link>
            {existingDuplicates.length > 0 && (
              <span
                className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 shrink-0"
                title={`Địa điểm này xuất hiện ở: ${existingDuplicates.map((d) => `Ngày ${d.dayIndex}`).join(", ")}`}
              >
                ⚠️ Trùng Ngày {Array.from(new Set(existingDuplicates.map((d) => d.dayIndex))).join(", ")}
              </span>
            )}
            {overlappingActivities.length > 0 && (
              <span
                className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 shrink-0"
                title={`Trùng khung giờ với: ${overlappingActivities.map((o) => `"${o.title}" (${o.time})`).join(", ")}`}
              >
                ⚠️ Trùng giờ với {overlappingActivities.map((o) => o.title).join(", ")}
              </span>
            )}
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
              <span className="text-xs font-medium text-emerald-700 font-semibold">Miễn phí</span>
            )}

            {/* Nút Khám phá / Sửa / Xóa */}
            <div className="ml-1 flex items-center gap-1 opacity-80 group-hover:opacity-100 transition-opacity">
              <Link
                href={discoverUrl}
                target="_blank"
                rel="noopener noreferrer"
                draggable={false}
                onDragStart={(e) => e.stopPropagation()}
                onClick={(e) => e.stopPropagation()}
                title={`Chuyển tới trang khám phá của "${item.title}"`}
                className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-slate-50 text-slate-600 hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700 transition-colors"
              >
                <IconCompass size={13} />
              </Link>
              {onUpdateActivity && (
                <button
                  onClick={() => {
                    setEditTime(item.time || "");
                    setEditTitle(item.title || "");
                    setSelectedPlaceId(item.placeId || null);
                    setEditType(item.type || "ACTIVITY");
                    setEditCost(item.costVnd || 0);
                    setEditDescription(item.description || "");
                    setEditLat(item.latitude ?? null);
                    setEditLng(item.longitude ?? null);
                    setIsEditing(true);
                  }}
                  title="Chỉnh sửa địa điểm, giờ hoặc giá"
                  className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-slate-50 text-slate-600 hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700 transition-colors"
                >
                  <IconEdit size={12} />
                </button>
              )}
              {onDeleteActivity && !item.costIncludedInAccommodation && (
                <button
                  onClick={handleDelete}
                  title="Xóa địa điểm này"
                  className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-slate-50 text-slate-500 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600 transition-colors"
                >
                  <IconTrash size={12} />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Tọa độ GPS (nếu có) */}
        {item.latitude && item.longitude && (
          <div className="mt-1 flex items-center gap-1 text-[11px] text-slate-400">
            <IconPin size={11} className="text-brand-500 shrink-0" />
            <span className="font-mono text-slate-500">{Number(item.latitude).toFixed(4)}, {Number(item.longitude).toFixed(4)}</span>
            <span className="text-slate-300">•</span>
            <span className="text-emerald-700 font-medium">Đã ghim vị trí bản đồ</span>
          </div>
        )}

        {/* Mô tả */}
        {item.description && (
          <p className="mt-2 text-[13px] leading-relaxed text-slate-600">
            {item.description}
          </p>
        )}

        {/* Lý do AI đề xuất (Rationale) */}
        {item.rationale && (
          <div className="mt-2.5 flex items-start gap-2 rounded-lg bg-brand-50/80 border border-brand-100/90 px-3 py-2 text-xs text-brand-950">
            <span className="font-semibold text-brand-700 shrink-0">💡 Vì sao AI chọn:</span>
            <span className="leading-relaxed">{item.rationale}</span>
          </div>
        )}

        {/* Bí kíp trải nghiệm thực tế (Experience Tip) */}
        {item.experienceTip && (
          <div className="mt-1.5 flex items-start gap-2 rounded-lg bg-amber-50/80 border border-amber-200/80 px-3 py-2 text-xs text-amber-950">
            <span className="font-semibold text-amber-700 shrink-0">✨ Mẹo từ AI:</span>
            <span className="leading-relaxed">{item.experienceTip}</span>
          </div>
        )}

        {/* Cảnh báo trùng lặp khung giờ (Overlap) */}
        {overlappingActivities.length > 0 && (
          <div className="mt-2 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/90 px-3 py-2 text-xs text-amber-900">
            <IconAlert size={14} className="text-amber-600 shrink-0 mt-0.5" />
            <div className="leading-snug">
              <strong>Lưu ý khung giờ:</strong> Hoạt động này đang bị trùng khung giờ với{" "}
              <strong>{overlappingActivities.map((o) => `"${o.title}" (${o.time})`).join(", ")}</strong>.
              Bạn có thể bấm biểu tượng bút sửa để điều chỉnh lại giờ nếu muốn tách biệt 2 hoạt động.
            </div>
          </div>
        )}

        {/* Ghi chú chi phí */}
        {item.description && cost === 0 && !item.costIncludedInAccommodation && (
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-100 pt-2.5 text-[11px] text-slate-500">
            <span>Không phát sinh chi phí</span>
          </div>
        )}

        {/* Chặng di chuyển tiếp theo (Transit Leg) */}
        {nextLeg && (
          <div className="mt-3.5 pt-2.5 border-t border-slate-100/90">
            {nextLeg.missingCoords ? (
              <div className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300/80 bg-amber-50/90 px-3 py-1.5 text-xs text-amber-800">
                <span className="text-amber-600 font-bold">⚠️</span>
                <span>
                  Chặng thiếu dữ liệu toạ độ GPS ({nextLeg.from} → {nextLeg.to}) — chưa thể ước tính thời gian di chuyển
                </span>
              </div>
            ) : nextLeg.status === "same_location" ? (
              <div className="inline-flex items-center gap-1.5 rounded-md bg-slate-100 px-2.5 py-1 text-xs text-slate-500">
                <span>📍 Cùng địa điểm (không phát sinh thời gian di chuyển)</span>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <div className="inline-flex items-center gap-1.5 rounded-full border border-sky-200/90 bg-sky-50/80 px-2.5 py-1 text-sky-800 shadow-2xs">
                  <span className="font-semibold text-sky-900">
                    🚗 ~{nextLeg.estimatedMinutes} phút
                  </span>
                  <span className="text-sky-300">·</span>
                  <span className="text-sky-700">{nextLeg.distanceKm} km</span>
                  <span className="rounded bg-sky-200/70 px-1.5 py-0.2 text-[10px] font-medium text-sky-800">
                    Ước tính
                  </span>
                  {nextLeg.byVehicle?.bike && (
                    <>
                      <span className="text-sky-300">·</span>
                      <span className="text-sky-600 font-normal" title="Thời gian nếu đi xe máy">
                        🛵 ~{nextLeg.byVehicle.bike.estimatedMinutes}p xe máy
                      </span>
                    </>
                  )}
                  {nextLeg.byVehicle?.walking && (
                    <>
                      <span className="text-sky-300">·</span>
                      <span className="text-sky-600 font-normal" title="Thời gian nếu đi bộ">
                        🚶 ~{nextLeg.byVehicle.walking.estimatedMinutes}p đi bộ
                      </span>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </li>
  );
}

function AddActivityForm({
  dayIndex,
  places,
  city,
  days,
  onSave,
  onCancel,
}: {
  dayIndex: number;
  places: Place[];
  city?: string;
  days?: DayPlan[];
  onSave: (activity: Activity) => void;
  onCancel: () => void;
}) {
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(null);
  const [time, setTime] = useState("16:00 - 17:30");
  const [title, setTitle] = useState("");
  const [type, setType] = useState<ActivityType>("ATTRACTION");
  const [costVnd, setCostVnd] = useState<number>(0);
  const [description, setDescription] = useState("");
  const [customLat, setCustomLat] = useState<number | null>(null);
  const [customLng, setCustomLng] = useState<number | null>(null);
  const [isMapPickerOpen, setIsMapPickerOpen] = useState(false);

  // Set các placeId đã được dùng trong toàn bộ lịch trình (loại trừ nơi lưu trú)
  const usedPlaceIds = useMemo(() => {
    const set = new Set<string>();
    if (!days) return set;
    days.forEach((d) => {
      (d.items || []).forEach((act) => {
        if (isHotelActivity(act, places)) return;
        if (act.placeId) set.add(act.placeId);
      });
    });
    return set;
  }, [days, places]);

  // Kiểm tra trùng lặp với các địa điểm đang có trong lịch trình (bỏ qua nếu là nơi lưu trú)
  const duplicateMatches = useMemo(() => {
    if (!title.trim() && !selectedPlaceId) return [];
    if (type === "HOTEL") return [];
    return findDuplicateActivities({
      days,
      targetPlaceId: selectedPlaceId,
      targetTitle: title,
      targetType: type,
      places,
    });
  }, [days, selectedPlaceId, title, type, places]);

  const handleSelectPlace = (place: Place | null) => {
    if (!place) {
      setSelectedPlaceId(null);
      return;
    }
    setSelectedPlaceId(place.id);
    setTitle(place.name);
    setType(place.category);
    setCostVnd(place.avgPriceVnd || 0);
    setDescription(place.address || place.description || "");
    if (typeof place.latitude === "number" && typeof place.longitude === "number") {
      setCustomLat(place.latitude);
      setCustomLng(place.longitude);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) return;

    if (duplicateMatches.length > 0) {
      const daysStr = Array.from(new Set(duplicateMatches.map((d) => `Ngày ${d.dayIndex}`))).join(", ");
      const confirmed = await confirmModal({
        title: "Cảnh báo trùng lặp địa điểm",
        message: `Địa điểm "${trimmedTitle}" đã có trong lịch trình (${daysStr}).\n\nBạn có chắc chắn muốn thêm địa điểm này vào Ngày ${dayIndex} không?`,
        type: "warning",
        confirmText: "Vẫn thêm",
        cancelText: "Hủy bỏ",
      });
      if (!confirmed) {
        return;
      }
    }

    const selectedPlace = places.find((p) => p.id === selectedPlaceId);
    onSave({
      id: `custom-${dayIndex}-${Date.now()}`,
      placeId: selectedPlaceId ?? undefined,
      time: time.trim() || "16:00 - 17:30",
      title: trimmedTitle,
      type,
      costVnd: Number(costVnd) || 0,
      description: description.trim() || undefined,
      latitude: customLat !== null ? customLat : (selectedPlace?.latitude ?? null),
      longitude: customLng !== null ? customLng : (selectedPlace?.longitude ?? null),
    });
  };

  return (
    <form onSubmit={handleSubmit} className="rounded-xl border border-brand-200 bg-brand-50/40 p-4 animate-fade-up">
      <p className="text-xs font-bold uppercase tracking-wider text-brand-900 mb-3">
        + Thêm điểm đến mới vào Ngày {dayIndex}
      </p>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {/* Bộ chọn địa điểm từ DB theo thành phố */}
        <PlacePickerSelect
          places={places}
          selectedPlaceId={selectedPlaceId}
          city={city}
          onSelect={handleSelectPlace}
          usedPlaceIds={usedPlaceIds}
        />

        <div>
          <label className="text-[11px] font-semibold text-slate-600 block mb-1">
            Khung giờ (Chọn khung giờ / mốc giờ)
          </label>
          <TimeRangeSelect
            value={time}
            onChange={(val) => setTime(val)}
          />
        </div>

        <div>
          <label className="text-[11px] font-semibold text-slate-600 block mb-1">
            Phân loại
          </label>
          <select
            value={type}
            onChange={(e) => setType(e.target.value as ActivityType)}
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-brand-500 focus:outline-none"
          >
            <option value="ATTRACTION">🏛️ Tham quan (Điểm check-in, Di tích)</option>
            <option value="RESTAURANT">🍜 Ăn uống (Ẩm thực, Quán nước)</option>
            <option value="ACTIVITY">☕ Nghỉ ngơi / Hoạt động cá nhân (Tự do, dạo phố, ngủ trưa...)</option>
            <option value="HOTEL">🏨 Nơi lưu trú (Khách sạn, Homestay)</option>
            <option value="TRANSPORT">🚗 Di chuyển (Đón xe, tàu bay...)</option>
          </select>
        </div>

        {/* Gợi ý hoạt động cá nhân & nghỉ ngơi */}
        <div className="sm:col-span-2">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] font-semibold text-slate-500">
              💡 Gợi ý nhanh hoạt động cá nhân / nghỉ ngơi:
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[
              { name: "Nghỉ ngơi tại phòng", type: "ACTIVITY", cost: 0 },
              { name: "Tắm biển tự do", type: "ACTIVITY", cost: 0 },
              { name: "Cà phê & thư giãn", type: "ACTIVITY", cost: 40000 },
              { name: "Dạo phố & ngắm hoàng hôn", type: "ACTIVITY", cost: 0 },
              { name: "Chuẩn bị hành lý & check-out", type: "ACTIVITY", cost: 0 },
              { name: "Gặp bạn bè / việc cá nhân", type: "ACTIVITY", cost: 0 },
            ].map((sug) => (
              <button
                key={sug.name}
                type="button"
                onClick={() => {
                  setTitle(sug.name);
                  setType("ACTIVITY");
                  setCostVnd(sug.cost);
                  setSelectedPlaceId(null);
                  setCustomLat(null);
                  setCustomLng(null);
                }}
                className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] text-slate-600 hover:border-brand-400 hover:bg-brand-50 hover:text-brand-700 transition-colors"
              >
                + {sug.name}
              </button>
            ))}
          </div>
        </div>

        <div className="sm:col-span-2">
          <label className="text-[11px] font-semibold text-slate-600 block mb-1">
            Tên địa điểm / Quán / Hoạt động
          </label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => {
              const val = e.target.value;
              setTitle(val);
              if (selectedPlaceId) {
                const sel = places.find((p) => p.id === selectedPlaceId);
                if (sel && sel.name !== val) {
                  setSelectedPlaceId(null);
                }
              }
            }}
            placeholder="VD: Quán Cơm Niêu Ba Miền, Nghỉ trưa tại phòng, Tắm biển tự do..."
            className={`w-full rounded-lg border bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:outline-none transition-colors ${
              duplicateMatches.length > 0
                ? "border-amber-400 focus:border-amber-500 ring-1 ring-amber-300"
                : "border-slate-300 focus:border-brand-500"
            }`}
          />
        </div>

        {/* Chọn vị trí trực tiếp trên Maps */}
        <div className="sm:col-span-2 rounded-lg border border-slate-200 bg-white p-3 space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5">
              <IconMap size={13} className="text-brand-600" /> Vị trí tọa độ trên bản đồ (Tùy chọn)
            </label>
            <button
              type="button"
              onClick={() => setIsMapPickerOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-brand-300 bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-700 hover:bg-brand-100 transition-colors shadow-2xs"
            >
              <IconPin size={13} className="text-brand-600" />
              {customLat && customLng ? "Đổi vị trí trên bản đồ" : "Chọn vị trí trực tiếp trên Maps"}
            </button>
          </div>

          {customLat && customLng ? (
            <div className="flex items-center justify-between rounded-md bg-emerald-50 border border-emerald-200 px-2.5 py-1.5 text-xs text-emerald-800">
              <span className="flex items-center gap-1.5 font-medium">
                <IconCheck size={13} className="text-emerald-600" />
                Tọa độ GPS: <span className="font-mono font-bold">{customLat.toFixed(6)}, {customLng.toFixed(6)}</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  setCustomLat(null);
                  setCustomLng(null);
                }}
                className="text-[11px] font-semibold text-slate-500 hover:text-red-600 underline ml-2"
              >
                Xóa tọa độ
              </button>
            </div>
          ) : (
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Nếu địa điểm là quán lạ hoặc chưa có trong CSDL, bạn có thể bấm <strong>&ldquo;Chọn vị trí trực tiếp trên Maps&rdquo;</strong> để ghim vị trí. Nếu chỉ là hoạt động nghỉ ngơi cá nhân, bạn có thể bỏ qua phần tọa độ này.
            </p>
          )}
        </div>

        <div className="sm:col-span-2">
          <label className="text-[11px] font-semibold text-slate-600 block mb-1">
            Chi phí ước tính (VND)
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="number"
              step={5000}
              min={0}
              value={costVnd}
              onChange={(e) => setCostVnd(Math.max(0, Number(e.target.value) || 0))}
              className="w-36 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:border-brand-500 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setCostVnd(0)}
              className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
            >
              Miễn phí (0 ₫)
            </button>
            {[50000, 100000, 150000, 200000].map((val) => (
              <button
                key={val}
                type="button"
                onClick={() => setCostVnd(val)}
                className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
              >
                {val / 1000}k
              </button>
            ))}
          </div>
        </div>

        <div className="sm:col-span-2">
          <label className="text-[11px] font-semibold text-slate-600 block mb-1">
            Ghi chú
          </label>
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="VD: Thử món ăn vặt, chụp ảnh hoàng hôn..."
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-brand-500 focus:outline-none"
          />
        </div>
      </div>

      {/* Hộp cảnh báo trùng lặp địa điểm trực quan trong form thêm mới */}
      {duplicateMatches.length > 0 && (
        <div className="mt-3.5 rounded-xl border border-amber-300 bg-amber-50/95 p-3.5 text-amber-900 shadow-2xs animate-fade-up">
          <div className="flex items-start gap-2.5">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-500 text-white font-bold text-xs mt-0.5">
              !
            </span>
            <div className="flex-1 space-y-1">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-amber-950 flex items-center gap-1.5">
                  <span>Cảnh báo: Trùng lặp địa điểm trong lịch trình</span>
                </p>
                <span className="rounded-full bg-amber-200/90 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                  Đã có {duplicateMatches.length} lần trong chuyến đi
                </span>
              </div>
              <p className="text-[12px] text-amber-800 leading-relaxed">
                Địa điểm <strong>&ldquo;{title.trim() || "này"}&rdquo;</strong> đã xuất hiện trong lịch trình:
              </p>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {duplicateMatches.map((dup, i) => (
                  <span
                    key={i}
                    className="inline-flex items-center gap-1 rounded-md bg-amber-100 border border-amber-300/80 px-2 py-0.5 text-[11px] font-medium text-amber-900"
                  >
                    📍 <strong>Ngày {dup.dayIndex}</strong>: {dup.title} {dup.time ? `(${dup.time})` : ""}
                  </span>
                ))}
              </div>
              <p className="text-[11px] text-amber-800 italic pt-1">
                💡 Bạn nên cân nhắc đổi sang địa điểm khác để tránh đi lặp lại cùng một điểm đến.
              </p>
            </div>
          </div>
        </div>
      )}

      <div className="mt-3.5 flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
        >
          Hủy
        </button>
        <button
          type="submit"
          className="rounded-lg bg-brand-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-brand-700"
        >
          + Thêm vào lịch trình
        </button>
      </div>

      <MapLocationPickerModal
        isOpen={isMapPickerOpen}
        onClose={() => setIsMapPickerOpen(false)}
        city={city}
        initialLat={customLat}
        initialLng={customLng}
        initialName={title}
        onSelectLocation={(loc) => {
          setCustomLat(loc.latitude);
          setCustomLng(loc.longitude);
          if (!title.trim() && loc.address) {
            setTitle(loc.address);
          }
        }}
      />
    </form>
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

export { getPlaceDiscoverUrl } from "../lib/routeUtils";
