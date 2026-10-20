"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import SiteHeader from "../components/SiteHeader";
import PipelinePanel from "../components/PipelinePanel";
import ItineraryTimeline, {
  countActivities,
} from "../components/ItineraryTimeline";
import BudgetSummary from "../components/BudgetSummary";
import dynamic from "next/dynamic";
const MapView = dynamic(() => import("../components/MapView"), {
  ssr: false,
  loading: () => (
    <div className="card h-[460px] flex items-center justify-center bg-slate-50 text-slate-400 text-sm">
      Đang tải bản đồ…
    </div>
  ),
});
import AIChatSidebar from "../components/AIChatSidebar";
import {
  IconSparkles,
  IconArrowRight,
  IconCalendar,
  IconUsers,
  IconWallet,
  IconPin,
  IconShield,
  IconTag,
  IconLink,
  IconCheck,
  IconBookmark,
  IconPlus,
  IconTrash,
} from "../components/Icons";
import { EXAMPLE_PROMPTS, MOCK_PLANNER_RESULT } from "../lib/mock";
import { apiFetch, useAuth } from "../lib/auth";
import { formatVND } from "../lib/format";
import type {
  Activity,
  ActivityType,
  AccommodationInfo,
  ConstraintItem,
  DayRouteInfo,
  Place,
  PlannerResult,
  PlannerStats,
  StatItem,
} from "../lib/types";
import { hydrateFromTrip, toPlanPayload, type ApiTrip } from "../lib/tripMapper";
import {
  saveActiveTripProgress,
  getActiveTripProgress,
  clearActiveTripStorage,
  updateActiveTripOwner,
} from "../lib/tripStorage";

type Tab = "timeline" | "map";
type Phase = "idle" | "loading" | "done";

/**
 * Chốt chặn số ngày — GIỐNG hệt backend (plannerController.DAY_COUNT_RE)
 * "Đi Hội An", "4 người", "tháng 12" → chặn; "2 ngày", "2 đêm", "3N" → qua.
 */
const DAY_COUNT_RE = /\d+\s*(?:ngày|ngay|đêm|dem|n\b)/i;

/** Các tùy chọn chọn nhanh cho những thông tin backend hỗ trợ */
const QUICK_OPTIONS = {
  cities: ["Đà Lạt", "Đà Nẵng", "Hội An", "Nha Trang", "Huế"],
  days: ["1 ngày", "2 ngày 1 đêm", "3 ngày 2 đêm", "4 ngày 3 đêm"],
  people: ["1 người", "2 người", "4 người", "Gia đình"],
  interests: ["Cà phê & chill", "Thiên nhiên", "Ẩm thực", "Check-in", "Văn hóa"],
};

/**
 * Trang chủ: nhập yêu cầu → chạy pipeline thật (`POST /api/planner/generate`)
 * → hiển thị kết quả.
 *
 * Response thật là `{ data: { intent, pool, itinerary }, meta }` — khác shape UI
 * nên được chuyển qua `adaptPlan()`. Nếu pipeline lỗi (thiếu API key, LLM
 * không phản hồi…) thì rơi về kết quả mẫu và ghi rõ trong giao diện.
 */
export interface ClarificationInfo {
  code: string;
  error?: string;
  ask_user: string;
  missing_fields: string[];
  suggestions?: {
    cities?: string[];
    days?: string[];
  };
}

export default function HomePage() {
  const { user } = useAuth();
  const [message, setMessage] = useState(EXAMPLE_PROMPTS[0]);

  function handleAppendTag(tag: string) {
    setMessage((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return tag;
      if (trimmed.toLowerCase().includes(tag.toLowerCase())) return trimmed;
      return `${trimmed}, ${tag}`;
    });
  }
  const [phase, setPhase] = useState<Phase>("idle");
  const [result, setResult] = useState<PlannerResult | null>(null);
  const [originalResult, setOriginalResult] = useState<PlannerResult | null>(null);
  const [source, setSource] = useState<"live" | "sample">("sample");
  const [notice, setNotice] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("timeline");
  const [itineraryId, setItineraryId] = useState<string | null>(null);
  const [clarification, setClarification] = useState<ClarificationInfo | null>(null);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [isConfirmingSave, setIsConfirmingSave] = useState(false);
  const [confirmedSave, setConfirmedSave] = useState(false);
  const [confirmSaveNotice, setConfirmSaveNotice] = useState<string | null>(null);
  const [shareInfo, setShareInfo] = useState<{
    isPublic: boolean;
    shareUrl: string | null;
  } | null>(null);
  const [shareMsg, setShareMsg] = useState<string | null>(null);
  // Bỏ qua persist lần đầu (khi result mới sinh ra từ pipeline / hydrate)
  const skipPersistRef = useRef(true);
  const prevUserRef = useRef(user);

  /** Đặt lại toàn bộ giao diện và xóa sạch bộ nhớ tạm */
  const reset = useCallback(() => {
    setPhase("idle");
    setResult(null);
    setOriginalResult(null);
    setMessage(EXAMPLE_PROMPTS[0]);
    setNotice(null);
    setItineraryId(null);
    setClarification(null);
    setSaveState("idle");
    setConfirmedSave(false);
    setConfirmSaveNotice(null);
    setShareInfo(null);
    setShareMsg(null);
    clearActiveTripStorage();
    if (typeof window !== "undefined" && window.location.search.includes("tripId")) {
      window.history.replaceState({}, "", "/");
    }
  }, []);

  // Lắng nghe sự kiện đăng xuất từ AuthContext (tất cả các trang / tab)
  useEffect(() => {
    const handleLogoutEvent = () => {
      reset();
    };

    window.addEventListener("tap:auth-logout", handleLogoutEvent);
    return () => {
      window.removeEventListener("tap:auth-logout", handleLogoutEvent);
    };
  }, [reset]);

  // Xử lý khi user thay đổi (đăng nhập tài khoản khác, hoặc đăng xuất)
  useEffect(() => {
    const prevUser = prevUserRef.current;
    prevUserRef.current = user;

    // Trường hợp 1: Người dùng đã đăng nhập vừa đăng xuất
    if (prevUser && !user) {
      reset();
      return;
    }

    // Trường hợp 2: Đổi sang tài khoản khác (User A -> User B)
    if (prevUser && user && prevUser.id !== user.id) {
      reset();
      return;
    }

    // Trường hợp 3: Khách (Guest) vừa đăng nhập -> chuyển quyền sở hữu bản nháp hiện tại
    if (!prevUser && user) {
      updateActiveTripOwner(user.id);
    }
  }, [user, reset]);

  // Khôi phục lịch trình & prompt gần nhất sau khi chuyển tab / refresh hoặc mở từ My Trips
  useEffect(() => {
    // 1. Kiểm tra tham số URL (?tripId=...) khi mở từ My Trips
    const urlParams = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
    const queryTripId = urlParams?.get("tripId");

    if (queryTripId) {
      let cancelled = false;
      apiFetch<{ data: ApiTrip }>(`/trips/${queryTripId}`)
        .then((res) => {
          if (cancelled || !res?.data) return;
          const trip = res.data;
          const adapted = hydrateFromTrip(trip);
          skipPersistRef.current = true;
          setResult(adapted);
          setOriginalResult(JSON.parse(JSON.stringify(adapted)));
          setItineraryId(queryTripId);
          setMessage(trip.title || `Lịch trình ${trip.city} ${trip.days} ngày`);
          setShareInfo({
            isPublic: Boolean(trip.isPublic),
            shareUrl: trip.shareSlug ? `/shared/${trip.shareSlug}` : null,
          });
          setSource("live");
          setPhase("done");
          saveActiveTripProgress({
            plan: adapted,
            phase: "done",
            itineraryId: queryTripId,
            prompt: trip.title || `Lịch trình ${trip.city} ${trip.days} ngày`,
            userId: user?.id,
          });
          // Scroll mượt đến kết quả
          setTimeout(() => {
            document
              .getElementById("result")
              ?.scrollIntoView({ behavior: "smooth", block: "start" });
          }, 150);
          // Xóa param trên URL một cách mượt mà
          if (typeof window !== "undefined" && window.history.replaceState) {
            window.history.replaceState({}, "", "/");
          }
        })
        .catch((err) => {
          console.warn("Không tải được trip từ query param:", err);
        });
      return () => {
        cancelled = true;
      };
    }

    // 2. Khôi phục từ storage theo logic TTL (24h) & kiểm tra Owner (tránh rò rỉ tài khoản khác)
    const progress = getActiveTripProgress<PlannerResult>(user?.id ?? null);
    if (progress) {
      if (progress.prompt) {
        setMessage(progress.prompt);
      }
      if (progress.plan && progress.plan.days && progress.plan.days.length > 0) {
        skipPersistRef.current = true;
        setResult(progress.plan);
        setOriginalResult(JSON.parse(JSON.stringify(progress.plan)));
        setSource("live");
        setPhase("done");
        if (progress.itineraryId) {
          setItineraryId(progress.itineraryId);
        }
      } else if (progress.phase === "loading") {
        setNotice(
          "Phiên tạo lịch trình trước đó bị gián đoạn do chuyển trang. Yêu cầu của bạn đã được giữ nguyên, hãy bấm 'Tạo lịch trình' để tiếp tục."
        );
      }

      // 3. Đồng bộ chi tiết từ database nếu có savedId
      if (progress.itineraryId) {
        let cancelled = false;
        apiFetch<{ data: ApiTrip }>(`/trips/${progress.itineraryId}`)
          .then((res) => {
            if (cancelled || !res?.data) return;
            const trip = res.data;
            const adapted = hydrateFromTrip(trip);
            skipPersistRef.current = true;
            setResult(adapted);
            setOriginalResult(JSON.parse(JSON.stringify(adapted)));
            setItineraryId(progress.itineraryId);
            setShareInfo({
              isPublic: Boolean(trip.isPublic),
              shareUrl: trip.shareSlug ? `/shared/${trip.shareSlug}` : null,
            });
            setSource("live");
            setPhase("done");
            saveActiveTripProgress({
              plan: adapted,
              phase: "done",
              itineraryId: progress.itineraryId,
              userId: user?.id,
            });
          })
          .catch((err: any) => {
            // Nếu lỗi 401/403/404 (chuyến đi không thuộc về user này nữa, hoặc đã bị xóa)
            if (err?.status === 401 || err?.status === 403 || err?.status === 404) {
              console.info("Chuyến đi không thể truy cập hoặc quyền hạn thay đổi, đặt lại trạng thái.");
              reset();
            } else {
              console.warn("Không đồng bộ được trip từ backend:", err);
            }
          });
        return () => {
          cancelled = true;
        };
      }
    }
  }, [user?.id, reset]);

  // Tự động lưu tiến trình kết quả hiện tại vào localStorage (với timestamp & owner)
  useEffect(() => {
    if (result && source === "live") {
      saveActiveTripProgress({
        plan: result,
        prompt: message,
        phase,
        itineraryId,
        userId: user?.id,
      });
    }
  }, [result, source, phase, message, itineraryId, user?.id]);

  // Persist edit trên UI → PUT /trips/:id (debounce 600ms)
  useEffect(() => {
    if (skipPersistRef.current) {
      skipPersistRef.current = false;
      return;
    }
    if (!itineraryId || !result || source !== "live") return;
    const t = setTimeout(() => {
      setSaveState("saving");
      apiFetch(`/trips/${itineraryId}`, {
        method: "PUT",
        json: { plan: toPlanPayload(result) },
      })
        .then(() => setSaveState("saved"))
        .catch((err) => {
          setSaveState("error");
          console.warn("Không lưu được thay đổi:", err);
        });
    }, 600);
    return () => clearTimeout(t);
  }, [result, itineraryId, source]);

  async function handleSubmit() {
    if (!message.trim() || phase === "loading") return;

    setClarification(null);
    setPhase("loading");
    setNotice(null);
    try {
      saveActiveTripProgress({
        phase: "loading",
        prompt: message,
        userId: user?.id,
      });
    } catch {}

    try {
      const res = await apiFetch<ApiPlannerResponse>("/planner/generate", {
        method: "POST",
        json: { message },
      });
      const adapted = adaptPlan(res, message);
      skipPersistRef.current = true;
      setResult(adapted);
      setOriginalResult(JSON.parse(JSON.stringify(adapted)));
      setSource("live");
      const newId = res.data.itineraryId ?? null;
      setItineraryId(newId);
      saveActiveTripProgress({
        plan: adapted,
        prompt: message,
        phase: "done",
        itineraryId: newId,
        userId: user?.id,
      });
      setSaveState("idle");
      setShareInfo(newId ? { isPublic: false, shareUrl: null } : null);
      setShareMsg(null);
      setConfirmedSave(false);
      setConfirmSaveNotice(null);
    } catch (err: any) {
      // Bắt các phản hồi Clarification (422) từ backend: thiếu ngày, thiếu thành phố, vượt maxDays...
      const payload = err?.payload as ClarificationInfo | undefined;
      if (
        payload &&
        (payload.code === "MISSING_DAYS" ||
          payload.code === "MISSING_CITY" ||
          payload.code === "MISSING_DESTINATION_AND_DAYS" ||
          payload.code === "EXCEEDED_MAX_DAYS")
      ) {
        setClarification(payload);
        setPhase("idle");
        return;
      }
      const errorMessage =
        err instanceof Error ? err.message : "lỗi không xác định";
      const missingDestinationData = errorMessage.includes(
        "Chưa có dữ liệu địa điểm",
      );
      const fallbackResult = missingDestinationData ? null : MOCK_PLANNER_RESULT;
      setResult(fallbackResult);
      if (fallbackResult) {
        setOriginalResult(JSON.parse(JSON.stringify(fallbackResult)));
      }
      setSource(missingDestinationData ? "live" : "sample");
      setNotice(
        missingDestinationData
          ? errorMessage
          : `Không gọi được pipeline (${errorMessage}). Đang hiển thị kết quả mẫu.`,
      );
    }

    setPhase("done");
    if (typeof window !== "undefined") {
      setTimeout(
        () =>
          document
            .getElementById("result")
            ?.scrollIntoView({ behavior: "smooth", block: "start" }),
        60,
      );
    }
  }

  const handleUpdateActivity = (
    dayIndex: number,
    activityIndex: number,
    updatedActivity: Activity
  ) => {
    setResult((prev) => {
      if (!prev) return prev;
      const newDays = prev.days.map((day) => {
        if (day.dayIndex !== dayIndex) return day;
        const newItems = [...day.items];
        newItems[activityIndex] = updatedActivity;
        const newEstimatedCost = newItems.reduce(
          (sum, it) => sum + (it.costIncludedInAccommodation ? 0 : (it.costVnd || 0)),
          0
        );
        return { ...day, items: newItems, estimatedCostVnd: newEstimatedCost };
      });

      const newActivitiesCost = newDays.reduce((sum, d) => sum + (d.estimatedCostVnd || 0), 0);
      const newTotalCost = newActivitiesCost + (prev.hotelCost || 0);
      const targetBudget = prev.budgetSummary.totalBudgetVnd;
      const isOver = newTotalCost > targetBudget;

      return {
        ...prev,
        days: newDays,
        activitiesCost: newActivitiesCost,
        budgetSummary: {
          ...prev.budgetSummary,
          estimatedTotalCostVnd: newTotalCost,
          isOverBudget: isOver,
          overBudgetByVnd: isOver ? newTotalCost - targetBudget : 0,
        },
      };
    });
  };

  const handleDeleteActivity = (dayIndex: number, activityIndex: number) => {
    setResult((prev) => {
      if (!prev) return prev;
      const newDays = prev.days.map((day) => {
        if (day.dayIndex !== dayIndex) return day;
        const newItems = day.items.filter((_, idx) => idx !== activityIndex);
        const newEstimatedCost = newItems.reduce(
          (sum, it) => sum + (it.costIncludedInAccommodation ? 0 : (it.costVnd || 0)),
          0
        );
        return { ...day, items: newItems, estimatedCostVnd: newEstimatedCost };
      });

      const newActivitiesCost = newDays.reduce((sum, d) => sum + (d.estimatedCostVnd || 0), 0);
      const newTotalCost = newActivitiesCost + (prev.hotelCost || 0);
      const targetBudget = prev.budgetSummary.totalBudgetVnd;
      const isOver = newTotalCost > targetBudget;

      return {
        ...prev,
        days: newDays,
        activitiesCost: newActivitiesCost,
        budgetSummary: {
          ...prev.budgetSummary,
          estimatedTotalCostVnd: newTotalCost,
          isOverBudget: isOver,
          overBudgetByVnd: isOver ? newTotalCost - targetBudget : 0,
        },
      };
    });
  };

  const handleAddActivity = (dayIndex: number, newActivity: Activity) => {
    setResult((prev) => {
      if (!prev) return prev;
      const newDays = prev.days.map((day) => {
        if (day.dayIndex !== dayIndex) return day;
        const newItems = [...day.items, newActivity];
        const newEstimatedCost = newItems.reduce(
          (sum, it) => sum + (it.costIncludedInAccommodation ? 0 : (it.costVnd || 0)),
          0
        );
        return { ...day, items: newItems, estimatedCostVnd: newEstimatedCost };
      });

      const newActivitiesCost = newDays.reduce((sum, d) => sum + (d.estimatedCostVnd || 0), 0);
      const newTotalCost = newActivitiesCost + (prev.hotelCost || 0);
      const targetBudget = prev.budgetSummary.totalBudgetVnd;
      const isOver = newTotalCost > targetBudget;

      return {
        ...prev,
        days: newDays,
        activitiesCost: newActivitiesCost,
        budgetSummary: {
          ...prev.budgetSummary,
          estimatedTotalCostVnd: newTotalCost,
          isOverBudget: isOver,
          overBudgetByVnd: isOver ? newTotalCost - targetBudget : 0,
        },
      };
    });
  };

  const handleUpdateBudget = (newBudgetVnd: number) => {
    setResult((prev) => {
      if (!prev) return prev;
      const total = prev.budgetSummary.estimatedTotalCostVnd;
      const isOver = total > newBudgetVnd;
      return {
        ...prev,
        budgetSummary: {
          ...prev.budgetSummary,
          totalBudgetVnd: newBudgetVnd,
          isOverBudget: isOver,
          overBudgetByVnd: isOver ? total - newBudgetVnd : 0,
          status: "complete",
        },
      };
    });
  };

  const handleResetOriginal = () => {
    if (originalResult) {
      setResult(JSON.parse(JSON.stringify(originalResult)));
    }
  };

  /** Xác nhận lưu lịch trình vào chuyến đi của tôi (Cơ sở dữ liệu) */
  async function handleConfirmSave() {
    if (!result) return;
    setIsConfirmingSave(true);
    setConfirmSaveNotice(null);
    try {
      let currentId = itineraryId;
      if (!currentId) {
        const tripRes = await apiFetch<{ data: { id: string } }>("/trips", {
          method: "POST",
          json: {
            title: result.title || `Chuyến đi ${result.intent.city}`,
            city: result.intent.city,
            days: result.intent.days,
            people: result.intent.people,
            totalBudgetVnd: result.budgetSummary.totalBudgetVnd,
          },
        });
        currentId = tripRes.data.id;
        setItineraryId(currentId);
        saveActiveTripProgress({
          itineraryId: currentId,
          userId: user?.id,
        });
      }

      await apiFetch(`/trips/${currentId}`, {
        method: "PUT",
        json: {
          title: result.title,
          city: result.intent.city,
          days: result.intent.days,
          people: result.intent.people,
          totalBudgetVnd: result.budgetSummary.totalBudgetVnd,
          plan: toPlanPayload(result),
        },
      });

      setConfirmedSave(true);
      setSaveState("saved");
      setConfirmSaveNotice(
        user
          ? "Lịch trình đã được xác nhận và lưu vào danh sách Chuyến đi của bạn thành công!"
          : "Lịch trình đã được xác nhận lưu trên trình duyệt của bạn! Đăng nhập để đồng bộ vào tài khoản của bạn."
      );
    } catch (err: any) {
      console.error("Lỗi khi xác nhận lưu lịch trình:", err);
      setConfirmSaveNotice(
        err instanceof Error ? err.message : "Có lỗi xảy ra khi lưu lịch trình."
      );
    } finally {
      setIsConfirmingSave(false);
    }
  }

  /** Bật/tắt chia sẻ công khai — PATCH /trips/:id/share. Bật xong tự copy link. */
  async function handleToggleShare() {
    if (!itineraryId || !shareInfo) return;
    const nextPublic = !shareInfo.isPublic;
    setShareMsg(null);
    try {
      const res = await apiFetch<{
        data: { isPublic: boolean; shareUrl: string | null };
      }>(`/trips/${itineraryId}/share`, {
        method: "PATCH",
        json: { isPublic: nextPublic },
      });
      setShareInfo({ isPublic: res.data.isPublic, shareUrl: res.data.shareUrl });
      if (res.data.isPublic && res.data.shareUrl) {
        const abs = `${window.location.origin}${res.data.shareUrl}`;
        if (navigator.clipboard) {
          navigator.clipboard.writeText(abs).catch(() => undefined);
        }
        setShareMsg("Đã bật chia sẻ — liên kết đã được sao chép.");
      } else {
        setShareMsg("Đã tắt chia sẻ — liên kết không còn truy cập được.");
      }
    } catch (err) {
      const status = (err as { status?: number }).status;
      setShareMsg(
        status === 401
          ? "Đăng nhập để chia sẻ lịch trình của bạn."
          : err instanceof Error
            ? err.message
            : "Không đổi được trạng thái chia sẻ."
      );
    }
  }

  /** Chat sidebar áp edit xong → thay result bằng bản mới nhất từ DB. */
  const handleTripUpdated = (trip: ApiTrip) => {
    const adapted = hydrateFromTrip(trip);
    skipPersistRef.current = true;
    setResult(adapted);
    setOriginalResult(JSON.parse(JSON.stringify(adapted)));
    setSaveState("idle");
  };

  const stats = useMemo<StatItem[]>(() => buildStats(result), [result]);

  return (
    <div className="min-h-screen bg-slate-50">
      <SiteHeader active="/" variant="glass" />

      {/* ============ Hero ============ */}
      <section className="relative overflow-hidden border-b border-slate-200 bg-white">
        {/* Nền trang trí */}
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.35]"
          aria-hidden="true"
          style={{
            backgroundImage:
              "radial-gradient(circle at 15% 20%, #c7d2fe 0, transparent 45%), radial-gradient(circle at 85% 15%, #fde68a 0, transparent 40%)",
          }}
        />

        <div className="relative mx-auto max-w-4xl px-4 py-14 sm:px-6 sm:py-20">
          <div className="text-center">
            <h1 className="text-3xl font-bold leading-tight tracking-tight text-slate-900 sm:text-5xl">
              Lên lịch trình phù hợp với chuyến đi của bạn
            </h1>

            <p className="mx-auto mt-3 max-w-2xl text-[15px] leading-relaxed text-slate-600 sm:text-base">
              Cho biết điểm đến, số ngày và điều bạn thích; bạn có thể chỉnh sửa lịch trình sau khi tạo.
            </p>
          </div>

          {/* Ô nhập yêu cầu trọng tâm */}
          <div className="mx-auto mt-8 max-w-3xl">
            <div className="card p-4 shadow-lift sm:p-5">
              {/* Gợi ý thông tin cần nêu */}
              <div className="mb-2.5 flex items-center gap-1.5 text-xs text-slate-500">
                <span className="font-semibold text-brand-600">💡 Gợi ý:</span>
                <span>Nên nêu rõ điểm đến, số ngày, số người, ngân sách và sở thích của bạn.</span>
              </div>

              <label htmlFor="prompt" className="sr-only">
                Yêu cầu lập lịch trình
              </label>
              <textarea
                id="prompt"
                value={message}
                onChange={(e) => {
                  setMessage(e.target.value);
                  try {
                    saveActiveTripProgress({
                      prompt: e.target.value,
                      userId: user?.id,
                    });
                  } catch {}
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                    e.preventDefault();
                    handleSubmit();
                  }
                }}
                rows={3}
                placeholder="Ví dụ: Đà Lạt 3 ngày, 2 người, thích cà phê và thiên nhiên"
                className="w-full resize-none border-0 bg-transparent px-1 py-1 text-[15px] leading-relaxed text-slate-800 outline-none placeholder:text-slate-400"
              />

              {/* Các trường chọn nhanh cho thông tin backend đã hỗ trợ */}
              <div className="border-t border-slate-100 pt-3 pb-1 space-y-2 text-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-slate-400 font-medium mr-1">Điểm đến:</span>
                  {QUICK_OPTIONS.cities.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => handleAppendTag(c)}
                      className="rounded-md border border-slate-200 bg-slate-50 hover:bg-brand-50 hover:border-brand-200 hover:text-brand-700 px-2 py-0.5 text-slate-700 transition-colors"
                    >
                      {c}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-slate-400 font-medium mr-1">Thời gian:</span>
                  {QUICK_OPTIONS.days.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => handleAppendTag(d)}
                      className="rounded-md border border-slate-200 bg-slate-50 hover:bg-brand-50 hover:border-brand-200 hover:text-brand-700 px-2 py-0.5 text-slate-700 transition-colors"
                    >
                      {d}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-slate-400 font-medium mr-1">Số người:</span>
                  {QUICK_OPTIONS.people.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => handleAppendTag(p)}
                      className="rounded-md border border-slate-200 bg-slate-50 hover:bg-brand-50 hover:border-brand-200 hover:text-brand-700 px-2 py-0.5 text-slate-700 transition-colors"
                    >
                      {p}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-slate-400 font-medium mr-1">Sở thích:</span>
                  {QUICK_OPTIONS.interests.map((it) => (
                    <button
                      key={it}
                      type="button"
                      onClick={() => handleAppendTag(`thích ${it.toLowerCase()}`)}
                      className="rounded-md border border-slate-200 bg-slate-50 hover:bg-brand-50 hover:border-brand-200 hover:text-brand-700 px-2 py-0.5 text-slate-700 transition-colors"
                    >
                      {it}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 mt-1">
                <span className="text-xs text-slate-400">
                  Nhấn{" "}
                  <kbd className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px]">
                    Ctrl
                  </kbd>{" "}
                  +{" "}
                  <kbd className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px]">
                    Enter
                  </kbd>{" "}
                  để tạo
                </span>

                <div className="flex items-center gap-2">
                  {phase === "done" && (
                    <button
                      type="button"
                      onClick={reset}
                      className="btn btn-secondary !px-3.5 !py-2.5 text-xs sm:text-sm inline-flex items-center gap-1.5"
                      title="Xóa tiến trình hiện tại và bắt đầu lại từ đầu"
                    >
                      <IconTrash size={15} />
                      Bắt đầu lại
                    </button>
                  )}
                  <button
                    onClick={handleSubmit}
                    disabled={phase === "loading" || !message.trim()}
                    className="btn btn-primary !px-5 !py-2.5"
                  >
                    {phase === "loading" ? (
                      <>
                        <Spinner className="h-4 w-4" />
                        Đang tạo lịch trình…
                      </>
                    ) : phase === "done" ? (
                      <>
                        <IconSparkles size={16} />
                        Tạo lịch trình mới
                      </>
                    ) : (
                      <>
                        Tạo lịch trình
                        <IconArrowRight size={16} />
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>

            {/* Hộp AI Clarification thông minh */}
            {clarification && (
              <div
                role="status"
                className="card mt-4 animate-fade-up border-brand-200 bg-brand-50/80 p-5 shadow-sm"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand-600 text-white shadow-sm">
                      <IconSparkles size={17} />
                    </span>
                    <div>
                      <p className="text-[15px] font-semibold text-brand-950">
                        AI cần làm rõ: {clarification.ask_user}
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-brand-700">
                        {clarification.missing_fields?.includes("city") &&
                        clarification.missing_fields?.includes("days")
                          ? "Bấm vào các gợi ý dưới đây để bổ sung nhanh điểm đến và thời gian:"
                          : clarification.missing_fields?.includes("city")
                          ? "Bấm chọn nhanh điểm đến bạn muốn ghé thăm:"
                          : "Bấm chọn nhanh số ngày bạn dự định đi:"}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => setClarification(null)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/60 hover:text-slate-600"
                    aria-label="Đóng"
                  >
                    ✕
                  </button>
                </div>

                {/* Các nút gợi ý thông minh */}
                <div className="mt-4 space-y-3">
                  {clarification.missing_fields?.includes("city") && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-semibold text-slate-500 mr-1">
                        Điểm đến:
                      </span>
                      {(
                        clarification.suggestions?.cities || [
                          "Đà Lạt",
                          "Đà Nẵng",
                          "Nha Trang",
                          "Hội An",
                          "Huế",
                          "Hà Nội",
                        ]
                      ).map((c) => (
                        <button
                          key={c}
                          onClick={() => {
                            setMessage((prev) => `${prev.trim()} đi ${c}`);
                            setClarification((prev) => {
                              if (!prev) return null;
                              const rem = prev.missing_fields.filter(
                                (f) => f !== "city"
                              );
                              if (rem.length === 0) return null;
                              return {
                                ...prev,
                                missing_fields: rem,
                                ask_user: "Bạn dự định đi trong mấy ngày vậy ạ?",
                              };
                            });
                          }}
                          className="rounded-full border border-brand-200 bg-white px-3 py-1 text-xs font-medium text-brand-800 shadow-2xs transition-all hover:border-brand-400 hover:bg-brand-100 hover:scale-105"
                        >
                          📍 {c}
                        </button>
                      ))}
                    </div>
                  )}

                  {clarification.missing_fields?.includes("days") && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-semibold text-slate-500 mr-1">
                        Thời gian:
                      </span>
                      {(
                        clarification.suggestions?.days || [
                          "1 ngày",
                          "2 ngày 1 đêm",
                          "3 ngày 2 đêm",
                          "4 ngày 3 đêm",
                        ]
                      ).map((d) => (
                        <button
                          key={d}
                          onClick={() => {
                            setMessage((prev) => `${prev.trim()} ${d}`);
                            setClarification((prev) => {
                              if (!prev) return null;
                              const rem = prev.missing_fields.filter(
                                (f) => f !== "days"
                              );
                              if (rem.length === 0) return null;
                              return {
                                ...prev,
                                missing_fields: rem,
                                ask_user:
                                  "Bạn dự định đi du lịch ở thành phố nào vậy ạ?",
                              };
                            });
                          }}
                          className="rounded-full border border-brand-200 bg-white px-3 py-1 text-xs font-medium text-brand-800 shadow-2xs transition-all hover:border-brand-400 hover:bg-brand-100 hover:scale-105"
                        >
                          ⏱️ {d}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Ví dụ điền nhanh */}
            <div className="mt-5 text-center">
              <p className="text-xs font-medium text-slate-500 mb-2.5">
                Ví dụ thực tế để điền nhanh:
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                {EXAMPLE_PROMPTS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setMessage(p)}
                    className="rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-600 shadow-2xs transition-all hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700 active:scale-98"
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ============ Trạng thái loading ============ */}
      {phase === "loading" && <LoadingPanel message={message} />}

      {/* ============ Kết quả ============ */}
      {phase === "done" && !result && notice && (
        <section className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
          <div
            role="alert"
            className="card border-amber-200 bg-amber-50 p-6 text-center"
          >
            <span className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-amber-100 text-amber-700">
              <IconShield size={19} />
            </span>
            <h2 className="mt-3 text-base font-semibold text-slate-900">
              Chưa thể tạo lịch trình
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-amber-900">
              {notice}
            </p>
            <button
              onClick={reset}
              className="mt-5 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
            >
              Chọn điểm đến khác
            </button>
          </div>
        </section>
      )}

      {phase === "done" && result && (
        <section id="result" className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
          <ResultHeader result={result} source={source} />

          {notice && (
            <p
              role="alert"
              className="mt-4 flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-800"
            >
              <IconShield size={15} />
              {notice}
            </p>
          )}

          {/* Thanh hành động chính: Xác nhận lưu lịch trình & Xem Chuyến đi */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brand-200 bg-white p-4 shadow-sm sm:p-5">
            <div className="flex items-center gap-3">
              <span
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-colors ${
                  confirmedSave
                    ? "bg-emerald-100 text-emerald-700"
                    : "bg-brand-50 text-brand-600"
                }`}
              >
                {confirmedSave ? (
                  <IconCheck size={22} />
                ) : (
                  <IconBookmark size={22} />
                )}
              </span>
              <div>
                <h3 className="text-sm font-bold text-slate-900 sm:text-base">
                  {confirmedSave
                    ? "✓ Lịch trình đã được xác nhận lưu!"
                    : "Xác nhận lưu lịch trình chuyến đi"}
                </h3>
                <p className="text-xs text-slate-500">
                  {confirmedSave
                    ? "Dữ liệu đã được lưu trữ an toàn trong CSDL, bạn có thể xem lại hoặc chỉnh sửa bất kỳ lúc nào."
                    : "Lưu toàn bộ điểm đến, chi phí và lộ trình vào danh sách chuyến đi của bạn."}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={reset}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 transition-colors"
                title="Xóa tiến trình hiện tại và bắt đầu lên lịch trình mới"
              >
                <IconPlus size={15} />
                Tạo chuyến đi mới
              </button>

              <button
                type="button"
                onClick={handleConfirmSave}
                disabled={isConfirmingSave}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-bold shadow-xs transition-all ${
                  confirmedSave
                    ? "bg-emerald-600 text-white hover:bg-emerald-700 ring-2 ring-emerald-200"
                    : "bg-brand-600 text-white hover:bg-brand-700 hover:shadow-md ring-2 ring-brand-200"
                }`}
              >
                {isConfirmingSave ? (
                  <>
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                    Đang lưu vào CSDL...
                  </>
                ) : confirmedSave ? (
                  <>
                    <IconCheck size={16} />
                    Đã xác nhận lưu
                  </>
                ) : (
                  <>
                    <IconBookmark size={16} />
                    Xác nhận lưu lịch trình
                  </>
                )}
              </button>

              {confirmedSave && (
                <Link
                  href="/my-trips"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 hover:border-brand-400 hover:bg-brand-50 hover:text-brand-700 transition-colors"
                >
                  Xem trong Chuyến đi của tôi →
                </Link>
              )}
            </div>
          </div>

          {/* Banner thông báo xác nhận lưu thành công */}
          {confirmedSave && confirmSaveNotice && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900 animate-fade-up">
              <div className="flex items-center gap-2">
                <IconCheck size={16} className="text-emerald-600 shrink-0" />
                <span>{confirmSaveNotice}</span>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={reset}
                  className="font-bold text-emerald-800 underline hover:text-emerald-950"
                >
                  + Lập lịch trình mới
                </button>
                {!user && (
                  <Link
                    href="/login"
                    className="font-bold text-emerald-800 underline hover:text-emerald-950 shrink-0"
                  >
                    Đăng nhập để đồng bộ
                  </Link>
                )}
              </div>
            </div>
          )}

          {/* Chia sẻ công khai / riêng tư */}
          {source === "live" && itineraryId && shareInfo && (
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
              <button
                onClick={handleToggleShare}
                className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-medium transition-colors ${
                  shareInfo.isPublic
                    ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                    : "border-slate-200 bg-white text-slate-600 hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700"
                }`}
              >
                <IconLink size={14} />
                {shareInfo.isPublic ? "Đang công khai — bấm để tắt" : "Chia sẻ công khai"}
              </button>
              {shareInfo.isPublic && shareInfo.shareUrl && (
                <button
                  onClick={() => {
                    navigator.clipboard
                      ?.writeText(`${window.location.origin}${shareInfo.shareUrl}`)
                      .then(() => setShareMsg("Đã sao chép liên kết chia sẻ."))
                      .catch(() => undefined);
                  }}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-600 transition-colors hover:border-brand-300 hover:text-brand-700"
                >
                  <IconLink size={13} className="mr-1 inline" />
                  Sao chép link /shared/{shareInfo.shareUrl.split("/").pop()}
                </button>
              )}
              {shareMsg && <span className="text-slate-500">{shareMsg}</span>}
            </div>
          )}

          {/* Trạng thái lưu khi chỉnh sửa trên UI */}
          {source === "live" && itineraryId && saveState !== "idle" && (
            <p
              aria-live="polite"
              className={`mt-2 text-xs ${
                saveState === "error" ? "text-rose-600" : "text-slate-500"
              }`}
            >
              {saveState === "saving"
                ? "Đang lưu thay đổi…"
                : saveState === "saved"
                  ? "✓ Đã lưu thay đổi vào chuyến đi của bạn"
                  : "⚠ Không lưu được thay đổi (kiểm tra đăng nhập)"}
            </p>
          )}

          {/* Grid: nội dung 2/3 + chat 1/3 */}
          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="lg:col-span-2">
              {/* Chỉ hiện thẻ ngân sách khi biết ngân sách (kết quả mẫu) —
                  pipeline thật chỉ trả tổng chi phí, không trả hạn mức. */}
              {result.budgetSummary.totalBudgetVnd > 0 && (
                <BudgetSummary
                  data={result.budgetSummary}
                  people={result.intent.people}
                  days={result.intent.days}
                  activitiesCost={result.activitiesCost}
                  hotelCost={result.hotelCost}
                  accommodation={result.accommodation}
                  onUpdateBudget={handleUpdateBudget}
                />
              )}

              {/* Thẻ Khách sạn lưu trú */}
              {result.hotel && (
                <div className="mt-4 rounded-xl border border-brand-200 bg-brand-50/60 p-4 shadow-sm">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center gap-1 rounded-md bg-brand-600 px-2 py-0.5 text-[11px] font-semibold text-white">
                          🏨 Nơi lưu trú
                        </span>
                        {result.accommodation?.distanceToAnchorKm != null && (
                          <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                            📍 Cách{" "}
                            {result.accommodation.anchorName || "điểm neo"}{" "}
                            {result.accommodation.distanceToAnchorKm} km
                          </span>
                        )}
                      </div>
                      <h3 className="mt-2 text-base font-bold text-slate-900">
                        {result.hotel.name}
                      </h3>
                      {result.hotel.address && (
                        <p className="mt-0.5 text-xs text-slate-600">
                          {result.hotel.address}
                        </p>
                      )}
                    </div>
                    {result.hotel.avgPriceVnd && (
                      <div className="text-right">
                        <span className="inline-block rounded-lg border border-brand-200 bg-white px-3 py-1 text-xs font-bold tabular-nums text-brand-700 shadow-sm">
                          {formatVND(result.hotel.avgPriceVnd)}/đêm
                        </span>
                        {result.accommodation && (
                          <p className="mt-1 text-[11px] text-slate-500">
                            x{result.accommodation.nights} đêm ={" "}
                            {result.accommodation.estimatedCostVnd != null
                              ? formatVND(result.accommodation.estimatedCostVnd)
                              : "Chưa xác định"}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Tab switch & Actions */}
              <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="text-lg font-bold tracking-tight text-slate-900">
                    Chi tiết hành trình
                  </h2>
                  <button
                    type="button"
                    onClick={handleConfirmSave}
                    disabled={isConfirmingSave}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold shadow-xs transition-colors ${
                      confirmedSave
                        ? "bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100"
                        : "bg-brand-600 text-white hover:bg-brand-700"
                    }`}
                    title="Xác nhận lưu chuyến đi này vào CSDL"
                  >
                    {isConfirmingSave ? (
                      <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                    ) : confirmedSave ? (
                      <IconCheck size={13} />
                    ) : (
                      <IconBookmark size={13} />
                    )}
                    {confirmedSave ? "Đã lưu" : "Xác nhận lưu"}
                  </button>
                  {originalResult && (
                    <button
                      onClick={handleResetOriginal}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-500 hover:border-brand-300 hover:text-brand-600 transition-colors shadow-xs"
                      title="Hoàn tác tất cả chỉnh sửa và khôi phục lịch trình ban đầu"
                    >
                      Khôi phục lịch trình gốc
                    </button>
                  )}
                </div>

                <div
                  role="tablist"
                  aria-label="Chế độ xem"
                  className="flex rounded-lg border border-slate-200 bg-slate-100 p-1"
                >
                  {(
                    [
                      ["timeline", "Timeline"],
                      ["map", "Bản đồ"],
                    ] as Array<[Tab, string]>
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      role="tab"
                      aria-selected={tab === key}
                      onClick={() => setTab(key)}
                      className={`rounded-md px-3.5 py-1.5 text-[13px] font-semibold transition-all ${
                        tab === key
                          ? "bg-white text-brand-700 shadow-sm"
                          : "text-slate-500 hover:text-slate-700"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-4">
                <div className={tab === "timeline" ? "block" : "hidden"}>
                  <ItineraryTimeline
                    days={result.days}
                    city={result.intent.city}
                    onUpdateActivity={handleUpdateActivity}
                    onDeleteActivity={handleDeleteActivity}
                    onAddActivity={handleAddActivity}
                  />
                </div>
                <div className={tab === "map" ? "block" : "hidden"}>
                  <MapView
                    days={result.days}
                    city={result.intent.city}
                    isVisible={tab === "map"}
                  />
                </div>
              </div>

              <EnginePanel
                stats={stats}
                unmet={result.unmetRequirements}
                errors={result.validationErrors}
              />
            </div>

            <div className="lg:col-span-1">
              <AIChatSidebar
                itineraryId={source === "live" ? itineraryId : null}
                onTripUpdated={handleTripUpdated}
              />
            </div>
          </div>
        </section>
      )}

      {/* ============ Cách hoạt động & Lưu ý dữ liệu ============ */}
      <PipelinePanel />

      {/* ============ Footer ============ */}
      <Footer />
    </div>
  );
}

/* ------------------------------------------------------------
   Các khối phụ
   ------------------------------------------------------------ */

function Spinner({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg className={`${className} animate-spin`} viewBox="0 0 24 24" fill="none">
      <circle
        className="opacity-25"
        cx="12"
        cy="12"
        r="10"
        stroke="currentColor"
        strokeWidth="4"
      />
      <path
        className="opacity-75"
        fill="currentColor"
        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
      />
    </svg>
  );
}

function detectDestinationName(msg: string): string {
  const cities = [
    "Đà Lạt",
    "Đà Nẵng",
    "Nha Trang",
    "Hội An",
    "Huế",
    "Hà Nội",
    "Sài Gòn",
    "TP. Hồ Chí Minh",
    "Phú Quốc",
    "Quy Nhơn",
    "Vũng Tàu",
    "Hạ Long",
    "Sa Pa",
    "Ninh Bình",
  ];
  for (const c of cities) {
    if (new RegExp(c, "i").test(msg)) {
      return c;
    }
  }
  return "";
}

function LoadingPanel({ message }: { message: string }) {
  const city = detectDestinationName(message);
  const title = city ? `Đang tạo lịch trình cho ${city}…` : "Đang tạo lịch trình…";

  return (
    <section className="mx-auto max-w-2xl px-4 py-16 sm:px-6">
      <div className="card animate-fade-up p-8 text-center sm:p-10 shadow-sm border border-slate-200">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 mb-4 ring-8 ring-brand-50/50">
          <Spinner className="h-7 w-7 text-brand-600" />
        </div>
        <h2 className="text-lg font-bold text-slate-900 sm:text-xl">
          {title}
        </h2>
        <p className="mx-auto mt-2 text-sm leading-relaxed text-slate-600 max-w-md">
          Hệ thống đang tìm kiếm địa điểm phù hợp trong cơ sở dữ liệu và sắp xếp lịch trình tối ưu. Quá trình này có thể mất vài giây.
        </p>
      </div>
    </section>
  );
}

function ResultHeader({
  result,
  source,
}: {
  result: PlannerResult;
  source: "live" | "sample";
}) {
  const acts = countActivities(result.days);

  const chips: Array<{ icon: JSX.Element; label: string; value: string }> = [
    {
      icon: <IconPin size={13} />,
      label: "Điểm đến",
      value: result.intent.city,
    },
    {
      icon: <IconCalendar size={13} />,
      label: "Thời lượng",
      value: `${result.intent.days} ngày ${result.intent.days - 1} đêm`,
    },
    {
      icon: <IconUsers size={13} />,
      label: "Số người",
      value: `${result.intent.people} người`,
    },
    {
      icon: <IconWallet size={13} />,
      label: "Tổng ước tính",
      value: formatVND(result.budgetSummary.estimatedTotalCostVnd),
    },
    {
      icon: <IconTag size={13} />,
      label: "Hoạt động",
      value: `${acts} điểm`,
    },
  ];

  return (
    <header className="animate-fade-up">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="eyebrow flex items-center gap-1.5 text-brand-600">
            <IconSparkles size={12} /> Kết quả đã tạo
          </p>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            {result.title}
          </h1>
        </div>

        <span
          className={`shrink-0 rounded-full border px-3 py-1 text-xs font-semibold ${
            source === "live"
              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
              : "border-accent-200 bg-accent-50 text-accent-700"
          }`}
        >
          {source === "live" ? "Kết quả thật từ pipeline" : "Dữ liệu mẫu"}
        </span>
      </div>

      {/* Chip thông số */}
      <div className="mt-4 flex flex-wrap gap-2">
        {chips.map((c) => (
          <span
            key={c.label}
            className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[13px] text-slate-600"
          >
            <span className="text-slate-400">{c.icon}</span>
            <span className="text-slate-400">{c.label}:</span>
            <span className="font-semibold text-slate-900">{c.value}</span>
          </span>
        ))}
      </div>

      {/* Giải thích từ LLM #2 */}
      <div className="mt-4 rounded-xl border border-brand-100 bg-brand-50/70 p-4">
        <p className="eyebrow text-brand-600">Diễn giải từ hệ thống</p>
        <p className="mt-1.5 text-sm leading-relaxed text-slate-700">
          {result.explanation}
        </p>
      </div>

      {/* Trạng thái ràng buộc & yêu cầu */}
      {result.constraintsSummary && result.constraintsSummary.length > 0 && (
        <div className="mt-4 rounded-xl border border-slate-200 bg-white p-4">
          <p className="eyebrow text-slate-500 mb-2.5">
            Kiểm định ràng buộc yêu cầu (4-State Constraints)
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {result.constraintsSummary.map((c) => {
              const badgeStyle =
                {
                  satisfied:
                    "bg-emerald-50 text-emerald-700 border-emerald-200",
                  unavailable: "bg-amber-50 text-amber-700 border-amber-200",
                  conflict:
                    "bg-rose-50 text-rose-700 border-rose-200 font-bold",
                  unverified: "bg-purple-50 text-purple-700 border-purple-200",
                }[c.status] || "bg-slate-50 text-slate-700 border-slate-200";

              const statusText =
                {
                  satisfied: "Đáp ứng",
                  unavailable: "Chưa có tại điểm đến",
                  conflict: "Xung đột địa lý",
                  unverified: "Chưa tối ưu",
                }[c.status] || c.status;

              return (
                <div
                  key={c.id}
                  className="flex items-start justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50/60 p-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-800 truncate">
                      {c.name}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {c.detail}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] ${badgeStyle}`}
                  >
                    {statusText}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </header>
  );
}

function EnginePanel({
  stats,
  unmet,
  errors,
}: {
  stats: StatItem[];
  unmet?: string[];
  errors?: string[];
}) {
  const hasIssues = (unmet?.length ?? 0) + (errors?.length ?? 0) > 0;

  return (
    <section className="card mt-6 overflow-hidden" aria-labelledby="engine-h">
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/70 px-5 py-4">
        <h2
          id="engine-h"
          className="flex items-center gap-2 text-[15px] font-semibold text-slate-900"
        >
          <span className="text-brand-600">
            <IconShield size={17} />
          </span>
          Số liệu pipeline
        </h2>
        <span className="eyebrow text-slate-400">Đo lường từng bước</span>
      </div>

      <div className="grid grid-cols-2 gap-px bg-slate-100 sm:grid-cols-3 lg:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="bg-white p-4">
            <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
              {s.label}
            </p>
            <p
              className={`mt-1 text-xl font-bold tabular-nums tracking-tight ${
                s.tone === "good"
                  ? "text-emerald-600"
                  : s.tone === "warn"
                    ? "text-amber-600"
                    : "text-slate-900"
              }`}
            >
              {s.value}
            </p>
            {s.hint && (
              <p className="mt-0.5 text-[11px] text-slate-400">{s.hint}</p>
            )}
          </div>
        ))}
      </div>

      {/* {hasIssues && (
        <div className="border-t border-slate-100 p-5">
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 shrink-0 text-amber-500">
              <IconShield size={16} />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900">
                Cảnh báo từ bộ kiểm tra
              </p>
              <ul className="mt-2 space-y-1.5">
                {(errors ?? []).map((e) => (
                  <li
                    key={e}
                    className="text-[13px] leading-relaxed text-rose-600"
                  >
                    • {e}
                  </li>
                ))}
                {(unmet ?? []).map((u) => (
                  <li
                    key={u}
                    className="text-[13px] leading-relaxed text-amber-700"
                  >
                    • {u}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )} */}
    </section>
  );
}

function Footer() {
  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-8 sm:flex-row sm:px-6">
        <div className="text-center sm:text-left">
          <p className="text-sm font-semibold text-slate-900">
            Travel AI Planner
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            LLM hiểu &amp; diễn giải · code tự dựng phần lõi thuật toán
          </p>
        </div>

        <nav className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-slate-500">
          <a href="#result" className="transition-colors hover:text-brand-600">
            Lịch trình
          </a>
          <a
            href="/my-trips"
            className="transition-colors hover:text-brand-600"
          >
            Chuyến đi của tôi
          </a>
          <a href="/shared" className="transition-colors hover:text-brand-600">
            Ví dụ chia sẻ
          </a>
          <a href="/login" className="transition-colors hover:text-brand-600">
            Đăng nhập
          </a>
        </nav>
      </div>
    </footer>
  );
}

/* ------------------------------------------------------------
   Chuyển response pipeline thật → shape UI (PlannerResult)
   ------------------------------------------------------------ */

interface ApiPlannerResponse {
  data: {
    itineraryId: string;
    intent: PlannerResult["intent"];
    pool: PlannerResult["pool"];
    itinerary: {
      title: string;
      totalCost: number;
      activitiesCost?: number;
      hotelCost?: number;
      hotel?: Place | null;
      accommodation?: AccommodationInfo | null;
      days: Array<{
        dayIndex: number;
        theme: string;
        estimatedCost: number;
        route?: DayRouteInfo;
        activities: Array<{
          time: string;
          note?: string;
          filledBy?: "llm" | "backend_fallback";
          costVnd?: number;
          costIncludedInAccommodation?: boolean;
          place?: {
            id: string;
            name: string;
            category: string;
            address: string | null;
            avgPriceVnd: number | null;
            latitude: number | null;
            longitude: number | null;
          } | null;
        }>;
      }>;
      budgetStatus?: "confirmed" | "incomplete";
      constraintsSummary?: ConstraintItem[];
      unmetRequirements?: string[];
      validationErrors?: string[];
      stats?: Partial<PlannerStats>;
    };
  };
  meta?: { validationErrors?: string[]; unmetRequirements?: string[] };
}

/**
 * Pipeline thật trả `itinerary.days[].activities[]` với object `place` lồng nhau,
 * còn UI cần `days[].items[]` phẳng. Đồng bộ `filledByFallback` và `route` từ Backend v10.
 */
function adaptPlan(res: ApiPlannerResponse, message: string): PlannerResult {
  const { intent, pool, itinerary } = res.data;
  const total = itinerary.totalCost ?? 0;

  const days = (itinerary.days ?? []).map((d) => ({
    dayIndex: d.dayIndex,
    theme: d.theme,
    estimatedCostVnd: d.estimatedCost ?? 0,
    route: d.route,
    items: (d.activities ?? []).map((a, i) => ({
      id: `${d.dayIndex}-${i}`,
      placeId: a.place?.id ?? (a as any).placeId ?? null,
      time: a.time,
      title: a.place?.name ?? a.note ?? "Hoạt động",
      description: a.note || a.place?.address || undefined,
      type: (a.place?.category as ActivityType) ?? "ACTIVITY",
      costVnd: a.costVnd ?? 0,
      costIncludedInAccommodation: a.costIncludedInAccommodation,
      filledByFallback: a.filledBy === "backend_fallback",
      latitude: a.place?.latitude ?? null,
      longitude: a.place?.longitude ?? null,
    })),
  }));

  const raw = itinerary.stats ?? {};
  const plannerTotal = raw.plannerTotal ?? 0;
  const plannerValid = raw.plannerValid ?? 0;
  const backendFilled = raw.backendFilled ?? 0;
  const hallucinated = raw.plannerHallucinated ?? 0;
  const semanticHard = raw.plannerSemanticHard ?? 0;
  const hasRequirementIssues =
    (itinerary.unmetRequirements?.length ?? 0) > 0 ||
    (itinerary.validationErrors?.length ?? 0) > 0;

  const stats: PlannerStats = {
    plannerTotal,
    plannerValid,
    plannerHallucinated: hallucinated,
    plannerDuplicate: raw.plannerDuplicate ?? 0,
    plannerSemanticHard: semanticHard,
    criticCaught: raw.criticCaught ?? 0,
    llmFilled: raw.llmFilled ?? plannerValid,
    backendFilled,
    skippedSlots: raw.skippedSlots ?? 0,
    hallucinations: hallucinated,
    hardCaught: semanticHard,
    plannerSelectionRate: plannerTotal
      ? (raw.llmFilled ?? plannerValid) / plannerTotal
      : 0,
  };

  // Ước tính trần ngân sách tham khảo theo mức phân loại (VND/người/ngày)
  const perPersonDaily =
    intent.budget === "low"
      ? 500000
      : intent.budget === "high"
        ? 3000000
        : 1500000;
  const targetBudget =
    perPersonDaily * (intent.people || 1) * (intent.days || 1);
  const isBudgetIncomplete = itinerary.budgetStatus === "incomplete";
  const isOver = !isBudgetIncomplete && intent.budget !== "high" && total > targetBudget;

  const visibleEstimatedCost = isBudgetIncomplete
    ? (itinerary.activitiesCost ?? total)
    : total;

  return {
    title: itinerary.title,
    explanation:
      `Lịch trình ${intent.days} ngày tại ${intent.city} cho ${intent.people} người, ` +
      `tổng chi phí ước tính ${formatVND(total)}. Yêu cầu: “${message.trim()}”.`,
    intent,
    pool,
    hotel: itinerary.hotel || null,
    accommodation: itinerary.accommodation || null,
    activitiesCost: itinerary.activitiesCost,
    hotelCost: itinerary.hotelCost,
    days,
    budgetStatus: isBudgetIncomplete ? "incomplete" : "confirmed",
    constraintsSummary: itinerary.constraintsSummary ?? [],
    budgetSummary: {
      totalBudgetVnd: targetBudget,
      estimatedTotalCostVnd: visibleEstimatedCost,
      isOverBudget: isOver,
      overBudgetByVnd: isOver ? total - targetBudget : 0,
      status: isBudgetIncomplete ? "incomplete" : "complete",
    },
    stats,
    unmetRequirements:
      itinerary.unmetRequirements ?? res.meta?.unmetRequirements ?? [],
    validationErrors:
      itinerary.validationErrors ?? res.meta?.validationErrors ?? [],
  };
}

/** Dựng danh sách stat từ PlannerResult (bỏ qua nếu chưa có stats). */
function buildStats(result: PlannerResult | null): StatItem[] {
  if (!result?.stats) return [];
  const s = result.stats;
  return [
    {
      label: "Tổng slot yêu cầu",
      value: s.plannerTotal,
      hint: "Khung thời gian lịch trình",
    },
    {
      label: "LLM tự lập lịch",
      value: s.llmFilled,
      hint: `${Math.round(s.plannerSelectionRate * 100)}% slot do LLM chọn`,
      tone: "good",
    },
    {
      label: "Backend bổ trợ",
      value: s.backendFilled,
      hint: "Fallback bảo toàn cấu trúc",
      tone: s.backendFilled > 0 ? "warn" : "good",
    },
    {
      label: "Lỗi Critic bắt được",
      value: s.criticCaught,
      hint: "Agent 3 rà soát độc lập",
    },
    {
      label: "Lọc địa điểm lạ",
      value: s.hallucinations,
      hint: "Bộ kiểm tra dữ liệu",
      tone: s.hallucinations > 0 ? "warn" : "good",
    },
    {
      label: "Trùng lặp bị chặn",
      value: s.plannerDuplicate,
      hint: "Quy tắc chống lặp địa điểm",
    },
    {
      label: "Sai ngữ nghĩa chặn",
      value: s.plannerSemanticHard,
      hint: "Lọc quán ăn vặt/sai bữa",
      tone: s.plannerSemanticHard > 0 ? "warn" : "good",
    },
    {
      label: "Slot bỏ qua",
      value: s.skippedSlots,
      hint: "Slot tùy chọn không bắt buộc",
      tone: s.skippedSlots > 0 ? "warn" : "good",
    },
  ];
}
