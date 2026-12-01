/**
 * Ánh xạ giữa Trip trong DB (GET /api/trips/:id hoặc GET /api/trips/shared/:slug)
 * và shape UI PlannerResult — dùng chung cho:
 *  - trang chủ: hydrate sau F5 + đồng bộ khi chat sửa lịch
 *  - /shared/[slug]: render lịch trình công khai (read-only)
 */
import type { ActivityType, PlannerResult } from "./types";

/** Shape trip từ API (đã include itineraryDays → items → place). */
export interface ApiTrip {
  id: string;
  title: string;
  city: string;
  days: number;
  people: number;
  totalBudgetVnd: number | null;
  budgetCapVnd?: number | null;
  createdAt?: string;
  /** Trạng thái chia sẻ (GET /trips/:id trả full model; /shared/:slug cũng có) */
  isPublic?: boolean;
  shareSlug?: string | null;
  /** Chỉ có ở GET /trips/shared/:slug */
  user?: { name: string | null; email?: string } | null;
  itineraryDays: Array<{
    dayIndex: number;
    estimatedCostVnd: number | null;
    items: Array<{
      order: number;
      startTime: string | null;
      estimatedCostVnd: number | null;
      title: string | null;
      description: string | null;
      category: string | null;
      includedInPackage: boolean;
      placeId: string | null;
      latitude: number | null;
      longitude: number | null;
      place?: {
        id: string;
        name: string;
        category: string;
        address: string | null;
        latitude: number | null;
        longitude: number | null;
      } | null;
    }>;
  }>;
}

/** DB trip → shape UI PlannerResult. */
export function hydrateFromTrip(trip: ApiTrip): PlannerResult {
  const days = trip.itineraryDays.map((d) => ({
    dayIndex: d.dayIndex,
    estimatedCostVnd: d.estimatedCostVnd ?? 0,
    items: d.items.map((it, i) => ({
      id: `${d.dayIndex}-${i}`,
      placeId: it.placeId,
      time: it.startTime ?? "",
      title: it.title || it.place?.name || "Hoạt động",
      description: it.description ?? it.place?.address ?? undefined,
      type:
        ((it.category as ActivityType) ||
          (it.place?.category as ActivityType) ||
          "ACTIVITY") as ActivityType,
      costVnd: it.estimatedCostVnd ?? 0,
      costIncludedInAccommodation: it.includedInPackage,
      // Tọa độ ghim tay luôn thắng tọa độ mặc định của Place.
      latitude: it.latitude ?? it.place?.latitude ?? null,
      longitude: it.longitude ?? it.place?.longitude ?? null,
    })),
  }));

  // activitiesCost: chỉ các item KHÔNG phải khách sạn (không bị includedInPackage)
  const activitiesCost = days.reduce(
    (s, d) =>
      s +
      d.items.reduce(
        (ds, it) => ds + (it.costIncludedInAccommodation ? 0 : (it.costVnd || 0)),
        0
      ),
    0
  );

  // hotelCost: tính từ item HOTEL với includedInPackage=true
  const rawHotelItems = trip.itineraryDays.flatMap((d) =>
    d.items.filter((it) => it.category === "HOTEL" || it.place?.category === "HOTEL" || it.includedInPackage)
  );
  // Khách sạn tính theo đêm: ưu tiên cộng đúng giá từng đêm nếu có nhiều đêm khác nhau, ngược lại nhân số đêm
  const nights = Math.max(0, trip.days - 1);
  const perNightPrices = rawHotelItems
    .slice(0, nights || rawHotelItems.length)
    .map((h) => {
      const pAvg = (h.place as any)?.avgPriceVnd;
      return (h.estimatedCostVnd && h.estimatedCostVnd > 0)
        ? h.estimatedCostVnd
        : (pAvg && pAvg > 0 ? pAvg : 350000);
    });
  const hotelPricePerNight = perNightPrices[0] ?? 0;

  const computedHotelCost =
    nights > 0 && perNightPrices.length >= nights
      ? perNightPrices.reduce((s, p) => s + p, 0)
      : hotelPricePerNight * nights;
  const dbTotal = trip.itineraryDays.reduce((s, d) => s + (d.estimatedCostVnd ?? 0), 0);
  const hotelCostDerived = computedHotelCost > 0 ? computedHotelCost : Math.max(0, dbTotal - activitiesCost);

  const selectedHotelPlace = (rawHotelItems[0]?.place as any) || null;

  const cap = trip.budgetCapVnd ?? trip.totalBudgetVnd ?? 0;
  const totalCost = activitiesCost + hotelCostDerived;
  const isOver = cap > 0 && totalCost > cap;
  return {
    title: trip.title,
    explanation: `Đã khôi phục lịch trình "${trip.title}" (${trip.city}, ${trip.days} ngày).`,
    intent: {
      city: trip.city,
      days: trip.days,
      people: trip.people,
      budget: "medium",
      interests: [],
      mealPreferences: { breakfast: [], lunch: [], dinner: [], general: [] },
      vibe: "tổng hợp",
    },
    pool: { hotels: 0, mainDining: 0, cafeAndSnacks: 0, attractions: 0 },
    days,
    activitiesCost,
    hotel: selectedHotelPlace,
    accommodation: selectedHotelPlace ? {
      required: true,
      status: "satisfied",
      hotel: selectedHotelPlace,
      nights,
      estimatedCostVnd: hotelCostDerived,
    } : null,
    hotelCost: hotelCostDerived || undefined,
    budgetSummary: {
      totalBudgetVnd: cap,
      estimatedTotalCostVnd: totalCost,
      isOverBudget: isOver,
      overBudgetByVnd: isOver ? totalCost - cap : 0,
      status: "complete",
    },
  };
}

/** UI PlannerResult → plan PUT /trips/:id (đồng bộ 2 chiều UI ↔ DB). */
export function toPlanPayload(r: PlannerResult) {
  return r.days.map((d) => ({
    dayIndex: d.dayIndex,
    estimatedCostVnd: d.estimatedCostVnd ?? null,
    items: d.items.map((it) => ({
      placeId: it.placeId ?? null,
      title: it.title,
      description: it.description ?? null,
      category: it.type,
      startTime: it.time || null,
      estimatedCostVnd: it.costVnd || 0,
      includedInPackage: Boolean(it.costIncludedInAccommodation),
      latitude: it.latitude ?? null,
      longitude: it.longitude ?? null,
    })),
  }));
}
