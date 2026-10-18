import { useState, useEffect } from "react";
import type { Activity, DayPlan, ActivityType, Place } from "../lib/types";
import { formatVND } from "../lib/format";
import { apiFetch } from "../lib/auth";
import {
  activityIcon,
  IconClock,
  IconPin,
  IconEdit,
  IconTrash,
  IconPlus,
  IconCheck,
} from "./Icons";

export type { Activity, DayPlan };

export interface ItineraryTimelineProps {
  days?: DayPlan[];
  city?: string;
  onUpdateActivity?: (dayIndex: number, activityIndex: number, updated: Activity) => void;
  onDeleteActivity?: (dayIndex: number, activityIndex: number) => void;
  onAddActivity?: (dayIndex: number, newActivity: Activity) => void;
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
 * Timeline hành trình theo ngày có hỗ trợ tương tác chỉnh sửa địa điểm, thời gian và giá.
 * Tự động tải danh sách địa điểm theo thành phố từ cơ sở dữ liệu.
 */
export default function ItineraryTimeline({
  days,
  city,
  onUpdateActivity,
  onDeleteActivity,
  onAddActivity,
}: ItineraryTimelineProps) {
  const [addingDayIndex, setAddingDayIndex] = useState<number | null>(null);
  const [places, setPlaces] = useState<Place[]>([]);
  const [loadingPlaces, setLoadingPlaces] = useState(false);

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
                      dayIndex={day.dayIndex}
                      activityIndex={index}
                      places={places}
                      city={city}
                      onUpdateActivity={onUpdateActivity}
                      onDeleteActivity={onDeleteActivity}
                    />
                  ))}
                </ol>
              )}

              {/* Khu vực thêm hoạt động mới */}
              {onAddActivity && (
                <div className="mt-4 pt-3 border-t border-slate-100">
                  {addingDayIndex === day.dayIndex ? (
                    <AddActivityForm
                      dayIndex={day.dayIndex}
                      places={places}
                      city={city}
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
    </div>
  );
}

/** Bộ chọn địa điểm có sẵn từ cơ sở dữ liệu theo thành phố đã xác định */
function PlacePickerSelect({
  places,
  selectedPlaceId,
  city,
  onSelect,
}: {
  places: Place[];
  selectedPlaceId?: string | null;
  city?: string;
  onSelect: (place: Place | null) => void;
}) {
  if (!places || places.length === 0) return null;

  const attractions = places.filter((p) => p.category === "ATTRACTION");
  const restaurants = places.filter((p) => p.category === "RESTAURANT");
  const activities = places.filter((p) => p.category === "ACTIVITY");
  const hotels = places.filter((p) => p.category === "HOTEL");

  return (
    <div className="sm:col-span-2 rounded-xl border border-brand-200 bg-brand-50/70 p-3 shadow-2xs">
      <div className="flex items-center justify-between mb-1.5">
        <label className="text-[11px] font-bold text-brand-900 flex items-center gap-1.5">
          <IconPin size={13} className="text-brand-600" />
          Chọn địa điểm từ CSDL ({city || "thành phố"}) — {places.length} điểm
        </label>
        {selectedPlaceId && (
          <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-100/90 px-2 py-0.5 rounded-full">
            ✓ Đã liên kết CSDL
          </span>
        )}
      </div>

      <select
        value={selectedPlaceId || ""}
        onChange={(e) => {
          const val = e.target.value;
          if (!val) {
            onSelect(null);
            return;
          }
          const found = places.find((p) => p.id === val) || null;
          onSelect(found);
        }}
        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 shadow-2xs focus:border-brand-500 focus:outline-none"
      >
        <option value="">
          -- Bấm chọn địa điểm có sẵn tại {city || "đây"} (tự điền tên, loại, giá, mô tả) --
        </option>
        {attractions.length > 0 && (
          <optgroup label={`🏛️ Điểm tham quan & Check-in (${attractions.length})`}>
            {attractions.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} {p.avgPriceVnd ? `• ${formatVND(p.avgPriceVnd)}` : "• Miễn phí"}
              </option>
            ))}
          </optgroup>
        )}
        {restaurants.length > 0 && (
          <optgroup label={`🍜 Quán ăn & Ẩm thực (${restaurants.length})`}>
            {restaurants.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} {p.avgPriceVnd ? `• ${formatVND(p.avgPriceVnd)}` : ""}
              </option>
            ))}
          </optgroup>
        )}
        {activities.length > 0 && (
          <optgroup label={`🎯 Vui chơi & Trải nghiệm (${activities.length})`}>
            {activities.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} {p.avgPriceVnd ? `• ${formatVND(p.avgPriceVnd)}` : "• Miễn phí"}
              </option>
            ))}
          </optgroup>
        )}
        {hotels.length > 0 && (
          <optgroup label={`🏨 Khách sạn & Nghỉ dưỡng (${hotels.length})`}>
            {hotels.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} {p.avgPriceVnd ? `• ${formatVND(p.avgPriceVnd)}/đêm` : ""}
              </option>
            ))}
          </optgroup>
        )}
      </select>
      <p className="mt-1 text-[10px] text-slate-500">
        💡 Bạn có thể chọn địa điểm trên để tự động nạp thông tin, hoặc tự sửa đổi tên, chi phí và ghi chú bên dưới theo ý muốn.
      </p>
    </div>
  );
}

function ActivityRow({
  item,
  dayIndex,
  activityIndex,
  places,
  city,
  onUpdateActivity,
  onDeleteActivity,
}: {
  item: Activity;
  dayIndex: number;
  activityIndex: number;
  places: Place[];
  city?: string;
  onUpdateActivity?: (dayIndex: number, activityIndex: number, updated: Activity) => void;
  onDeleteActivity?: (dayIndex: number, activityIndex: number) => void;
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(item.placeId || null);
  const [editTime, setEditTime] = useState(item.time || "");
  const [editTitle, setEditTitle] = useState(item.title || "");
  const [editType, setEditType] = useState<ActivityType>(item.type || "ACTIVITY");
  const [editCost, setEditCost] = useState<number>(item.costVnd || 0);
  const [editDescription, setEditDescription] = useState(item.description || "");

  const style = TYPE_STYLE[item.type] ?? DEFAULT_TYPE_STYLE;
  const Icon = activityIcon[item.type] ?? IconPin;
  const cost = item.costVnd ?? 0;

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
  };

  const handleSave = () => {
    if (!editTitle.trim()) return;
    const selectedPlace = places.find((p) => p.id === selectedPlaceId);
    if (onUpdateActivity) {
      onUpdateActivity(dayIndex, activityIndex, {
        ...item,
        placeId: selectedPlaceId ?? item.placeId ?? null,
        time: editTime.trim(),
        title: editTitle.trim(),
        type: editType,
        costVnd: Number(editCost) || 0,
        description: editDescription.trim() || undefined,
        latitude: selectedPlace?.latitude ?? item.latitude,
        longitude: selectedPlace?.longitude ?? item.longitude,
      });
    }
    setIsEditing(false);
  };

  const handleDelete = () => {
    if (confirm(`Bạn có chắc muốn xóa hoạt động "${item.title}"?`)) {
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
            />

            <div>
              <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                Thời gian (Khung giờ)
              </label>
              <input
                type="text"
                value={editTime}
                onChange={(e) => setEditTime(e.target.value)}
                placeholder="VD: 08:00 - 09:30"
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-brand-500 focus:outline-none"
              />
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
                <option value="RESTAURANT">Ăn uống (Ẩm thực)</option>
                <option value="ATTRACTION">Tham quan (Điểm check-in)</option>
                <option value="ACTIVITY">Hoạt động / Giải trí</option>
                <option value="HOTEL">Nơi lưu trú</option>
                <option value="TRANSPORT">Di chuyển</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                Tên địa điểm
              </label>
              <input
                type="text"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                placeholder="VD: Quán Cơm Niêu Ba Miền, Chợ Cồn..."
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-brand-500 focus:outline-none"
              />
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
        </div>
      </li>
    );
  }

  return (
    <li className="group relative pb-6 pl-7 last:pb-0">
      {/* Mốc trên timeline */}
      <span
        className="absolute -left-[13px] top-1 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-white text-slate-500 ring-1 ring-slate-200"
        aria-hidden="true"
      >
        <Icon size={13} />
      </span>

      <div className="rounded-xl border border-slate-200 bg-white p-4 transition-all hover:border-brand-200 hover:shadow-card">
        {/* Dòng đầu: giờ + tên + giá + nút action */}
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

            {/* Nút Sửa / Xóa */}
            {(onUpdateActivity || onDeleteActivity) && (
              <div className="ml-1 flex items-center gap-1 opacity-80 group-hover:opacity-100 transition-opacity">
                {onUpdateActivity && (
                  <button
                    onClick={() => {
                      setEditTime(item.time || "");
                      setEditTitle(item.title || "");
                      setEditType(item.type || "ACTIVITY");
                      setEditCost(item.costVnd || 0);
                      setEditDescription(item.description || "");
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
            )}
          </div>
        </div>

        {/* Mô tả */}
        {item.description && (
          <p className="mt-2 text-[13px] leading-relaxed text-slate-600">
            {item.description}
          </p>
        )}

        {/* Ghi chú chi phí */}
        {item.description && cost === 0 && !item.costIncludedInAccommodation && (
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-100 pt-2.5 text-[11px] text-slate-400">
            <span>Không phát sinh chi phí</span>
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
  onSave,
  onCancel,
}: {
  dayIndex: number;
  places: Place[];
  city?: string;
  onSave: (activity: Activity) => void;
  onCancel: () => void;
}) {
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(null);
  const [time, setTime] = useState("16:00 - 17:30");
  const [title, setTitle] = useState("");
  const [type, setType] = useState<ActivityType>("ATTRACTION");
  const [costVnd, setCostVnd] = useState<number>(0);
  const [description, setDescription] = useState("");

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
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const selectedPlace = places.find((p) => p.id === selectedPlaceId);
    onSave({
      id: `custom-${dayIndex}-${Date.now()}`,
      placeId: selectedPlaceId ?? undefined,
      time: time.trim() || "16:00 - 17:30",
      title: title.trim(),
      type,
      costVnd: Number(costVnd) || 0,
      description: description.trim() || undefined,
      latitude: selectedPlace?.latitude ?? null,
      longitude: selectedPlace?.longitude ?? null,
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
        />

        <div>
          <label className="text-[11px] font-semibold text-slate-600 block mb-1">
            Khung giờ
          </label>
          <input
            type="text"
            value={time}
            onChange={(e) => setTime(e.target.value)}
            placeholder="VD: 14:00 - 16:00"
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-brand-500 focus:outline-none"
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
            <option value="ATTRACTION">Tham quan (Điểm check-in)</option>
            <option value="RESTAURANT">Ăn uống (Ẩm thực)</option>
            <option value="ACTIVITY">Hoạt động / Trải nghiệm</option>
            <option value="HOTEL">Lưu trú</option>
          </select>
        </div>

        <div className="sm:col-span-2">
          <label className="text-[11px] font-semibold text-slate-600 block mb-1">
            Tên địa điểm / Quán
          </label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="VD: Chợ Đêm Helio, Cà phê ngắm hoàng hôn..."
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-brand-500 focus:outline-none"
          />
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
