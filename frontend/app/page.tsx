"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import SiteHeader from "../components/SiteHeader";
import PipelinePanel from "../components/PipelinePanel";
import StreamProgress, { type StreamStep } from "../components/StreamProgress";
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
import CreateTripModal from "../components/CreateTripModal";
import { confirmModal } from "../components/AppDialog";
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
  IconEdit,
  IconCopy,
  IconChevronDown,
  IconChevronUp,
} from "../components/Icons";
import {
  EXAMPLE_PROMPTS,
  MOCK_PLANNER_RESULT,
  SCENARIO_PROMPTS,
  CITY_CONTEXT_TAGS,
} from "../lib/mock";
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
import { recalcRoutes, recalculateActivityTimes, parseTimeToMinutes } from "../lib/routeUtils";
import {
  saveActiveTripProgress,
  getActiveTripProgress,
  clearActiveTripStorage,
  updateActiveTripOwner,
} from "../lib/tripStorage";

type Tab = "timeline" | "map";
type Phase = "idle" | "loading" | "done";

/** Các tùy chọn chọn nhanh cho những thông tin backend hỗ trợ */
const QUICK_OPTIONS = {
  cities: ["Đà Lạt", "Đà Nẵng", "Phú Quốc", "Hà Nội", "TP. Hồ Chí Minh", "Sa Pa", "Hội An", "Ninh Bình", "Nha Trang", "Quy Nhơn", "Hạ Long", "Huế", "Vũng Tàu", "Cần Thơ"],
  days: ["1 ngày", "2 ngày 1 đêm", "3 ngày 2 đêm", "4 ngày 3 đêm"],
  people: ["1 người", "2 người", "4 người", "Gia đình"],
  interests: ["Cà phê & chill", "Thiên nhiên", "Ẩm thực", "Check-in", "Văn hóa"],
};

export interface ClarificationInfo {
  code: string;
  error?: string;
  ask_user: string;
  unsupported_city?: string;
  missing_fields: string[];
  suggestions?: {
    cities?: string[];
    days?: string[];
    people?: string[];
  };
  detected_entities?: {
    cities?: string[];
    days?: number[];
    people?: string[];
  };
}

export default function HomePage() {
  const { user } = useAuth();
  const [message, setMessage] = useState(EXAMPLE_PROMPTS[0]);

  // Nhận diện thành phố hiện tại đang có trong prompt của người dùng
  const currentCity = useMemo(() => {
    const norm = message.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");
    for (const c of QUICK_OPTIONS.cities) {
      const cNorm = c.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");
      if (norm.includes(cNorm)) return c;
    }
    return null;
  }, [message]);

  /** Chèn / thay thế tham số thông minh theo ngữ cảnh thay vì nối chuỗi cơ học */
  function handleSmartInsert(type: "city" | "days" | "people" | "interest", value: string) {
    setMessage((prev) => {
      let trimmed = prev.trim();
      if (!trimmed) {
        if (type === "city") return `${value} 3 ngày 2 đêm, 2 người, thích khám phá và ẩm thực`;
        if (type === "days") return `Đà Lạt ${value}, 2 người, thích chill`;
        if (type === "people") return `Đà Lạt 3 ngày 2 đêm, ${value}, thích ẩm thực`;
        return `Đà Lạt 3 ngày 2 đêm, thích ${value.toLowerCase()}`;
      }

      if (type === "city") {
        for (const c of QUICK_OPTIONS.cities) {
          const regex = new RegExp(`\\b${c}\\b`, "i");
          if (regex.test(trimmed)) {
            return trimmed.replace(regex, value);
          }
        }
        if (/(?:\d+\s*(?:ngày|ngay|n\b))/i.test(trimmed)) {
          return `${value} ${trimmed}`;
        }
        return `${trimmed}, ${value}`;
      }

      if (type === "days") {
        const dayPattern = /(?:\d+\s*(?:ngày|ngay)(?:\s*\d+\s*(?:đêm|dem))?|\d+n\d+[đd]|\d+\s*(?:ngày|ngay|n\b))/i;
        if (dayPattern.test(trimmed)) {
          return trimmed.replace(dayPattern, value);
        }
        return `${trimmed}, ${value}`;
      }

      if (type === "people") {
        const peoplePattern = /(?:\d+\s*(?:người|nguoi|đứa|dua|bạn|ban|khách|khach|pax)|gia đình(?:\s*\d+\s*người)?|cặp đôi|hai vợ chồng|2 vợ chồng|2 vc)/i;
        if (peoplePattern.test(trimmed)) {
          return trimmed.replace(peoplePattern, value);
        }
        return `${trimmed}, ${value}`;
      }

      if (type === "interest") {
        const cleanTag = value.replace(/^[\p{Emoji}\s]+/u, "").trim();
        if (trimmed.toLowerCase().includes(cleanTag.toLowerCase())) {
          return trimmed;
        }
        return `${trimmed}, thích ${cleanTag.toLowerCase()}`;
      }

      return trimmed;
    });
  }

  const [phase, setPhase] = useState<Phase>("idle");
  const [result, setResult] = useState<PlannerResult | null>(null);
  const [originalResult, setOriginalResult] = useState<PlannerResult | null>(null);
  const [source, setSource] = useState<"live" | "sample">("sample");
  const [notice, setNotice] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("timeline");
  const [highlightedActivity, setHighlightedActivity] = useState<{
    id?: string;
    title?: string;
    dayIndex?: number;
  } | null>(null);
  const highlightTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const triggerHighlightActivity = useCallback(
    (target: { id?: string; title?: string; dayIndex?: number } | null) => {
      if (highlightTimeoutRef.current) {
        clearTimeout(highlightTimeoutRef.current);
      }
      if (!target) {
        setHighlightedActivity(null);
        return;
      }
      // Tự động chuyển tab sang timeline và cuộn tới hoạt động đang được chỉnh sửa
      setTab("timeline");
      setHighlightedActivity(target);

      highlightTimeoutRef.current = setTimeout(() => {
        setHighlightedActivity(null);
      }, 7000);
    },
    []
  );
  const [itineraryId, setItineraryId] = useState<string | null>(null);
  const [clarification, setClarification] = useState<ClarificationInfo | null>(null);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [isConfirmingSave, setIsConfirmingSave] = useState(false);
  const [confirmedSave, setConfirmedSave] = useState(false);
  const [confirmSaveNotice, setConfirmSaveNotice] = useState<string | null>(null);
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState("");
  const [shareInfo, setShareInfo] = useState<{
    isPublic: boolean;
    shareUrl: string | null;
  } | null>(null);
  const [shareMsg, setShareMsg] = useState<string | null>(null);
  const [showEngineDetails, setShowEngineDetails] = useState(false);
  const [streamSteps, setStreamSteps] = useState<StreamStep[]>([]);
  const [isManualModalOpen, setIsManualModalOpen] = useState(false);
  const [prefilledCity, setPrefilledCity] = useState<string | undefined>(undefined);

  const handleManualTripCreated = (trip: ApiTrip) => {
    const adapted = hydrateFromTrip(trip);
    skipPersistRef.current = true;
    setResult(adapted);
    setItineraryId(trip.id);
    setPhase("done");
    saveActiveTripProgress({
      itineraryId: trip.id,
      userId: user?.id,
    });
    setNotice(
      `Đã tạo lịch trình "${trip.title}" (${trip.days} ngày). Bạn có thể bấm "+ Thêm điểm đến / hoạt động" để tự do lên kế hoạch!`
    );
    setTimeout(() => setNotice(null), 6000);
    if (typeof window !== "undefined") {
      window.history.replaceState({}, "", `/?tripId=${trip.id}`);
    }
  };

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
    setShowEngineDetails(false);
    setStreamSteps([]);
    clearActiveTripStorage();
    if (typeof window !== "undefined" && window.location.search.includes("tripId")) {
      window.history.replaceState({}, "", "/");
    }
  }, []);

  // Lắng nghe sự kiện đăng xuất từ AuthContext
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

    if (prevUser && !user) {
      reset();
      return;
    }

    if (prevUser && user && prevUser.id !== user.id) {
      reset();
      return;
    }

    if (!prevUser && user) {
      updateActiveTripOwner(user.id);
    }
  }, [user, reset]);

  // Khôi phục lịch trình & prompt gần nhất
  useEffect(() => {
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
          setTimeout(() => {
            document
              .getElementById("result")
              ?.scrollIntoView({ behavior: "smooth", block: "start" });
          }, 150);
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

    const queryCity = urlParams?.get("city") || urlParams?.get("destination");
    const queryMustVisit = urlParams?.get("mustVisit") || urlParams?.get("place");

    if (queryCity) {
      setPrefilledCity(queryCity);
    }

    if (queryMustVisit) {
      const generatedPrompt = queryCity
        ? `Lên lịch trình ${queryCity} 3 ngày 2 đêm, nhất định phải ghé ${queryMustVisit}`
        : `Lên lịch trình du lịch 3 ngày 2 đêm, nhất định phải ghé ${queryMustVisit}`;
      setMessage(generatedPrompt);
      setPhase("idle");
      setResult(null);
      setNotice(
        `✨ Đã thêm "${queryMustVisit}" (${queryCity || "điểm đến"}) vào yêu cầu lịch trình. Bạn có thể bấm "Tạo lịch trình AI" hoặc chọn thêm ngày bên dưới!`
      );
      if (typeof window !== "undefined" && window.history.replaceState) {
        window.history.replaceState({}, "", "/");
      }
      setTimeout(() => {
        const promptEl = document.getElementById("prompt");
        if (promptEl) {
          promptEl.focus();
          promptEl.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      }, 200);
      return;
    } else if (queryCity) {
      const generatedPrompt = `Lên lịch trình ${queryCity} 3 ngày 2 đêm`;
      setMessage(generatedPrompt);
      setPhase("idle");
      setResult(null);
      setNotice(
        `✨ Đã chọn điểm đến "${queryCity}". Bạn có thể bấm "Tạo lịch trình AI" hoặc tùy chỉnh yêu cầu bên dưới!`
      );
      if (typeof window !== "undefined" && window.history.replaceState) {
        window.history.replaceState({}, "", "/");
      }
      setTimeout(() => {
        const promptEl = document.getElementById("prompt");
        if (promptEl) {
          promptEl.focus();
          promptEl.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      }, 200);
      return;
    }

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

  // Tự động lưu tiến trình kết quả hiện tại vào localStorage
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
        json: {
          title: result.title,
          city: result.intent.city,
          days: result.days.length,
          people: result.intent.people,
          budgetCapVnd: result.budgetSummary.totalBudgetVnd,
          plan: toPlanPayload(result),
        },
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
    setStreamSteps([]);
    try {
      saveActiveTripProgress({
        phase: "loading",
        prompt: message,
        userId: user?.id,
      });
    } catch {}

    // ── SSE Streaming via POST /api/planner/stream ────────────────────────
    const API_BASE =
      process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api";
    const token =
      typeof window !== "undefined" ? localStorage.getItem("tap_token") : null;

    try {
      const response = await fetch(`${API_BASE}/planner/stream`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ message }),
      });

      if (!response.ok || !response.body) {
        throw new Error(`HTTP ${response.status}`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });

        // SSE format: "event: <name>\ndata: {...}\n\n"
        const parts = buffer.split("\n\n");
        buffer = parts.pop() ?? "";

        for (const part of parts) {
          const eventMatch = part.match(/^event: (.+)$/m);
          const dataMatch = part.match(/^data: (.+)$/m);
          if (!eventMatch || !dataMatch) continue;

          const eventName = eventMatch[1].trim();
          let data: any;
          try {
            data = JSON.parse(dataMatch[1]);
          } catch {
            continue;
          }

          if (eventName === "progress") {
            // Cập nhật hoặc thêm step mới vào danh sách
            setStreamSteps((prev) => {
              const idx = prev.findIndex((s) => s.step === data.step);
              const newStep: StreamStep = {
                step: data.step,
                message: data.message ?? "",
                done: data.doneMs !== undefined || Boolean(data.message?.includes("✅")),
                doneMs: data.doneMs,
                hotels: data.hotels,
                dining: data.dining,
                attractions: data.attractions,
                filled: data.filled,
                skipped: data.skipped,
                totalKm: data.totalKm,
              };
              if (idx === -1) return [...prev, newStep];
              const updated = [...prev];
              updated[idx] = newStep;
              return updated;
            });
          } else if (eventName === "clarification") {
            setClarification(data as ClarificationInfo);
            setPhase("idle");
            return;
          } else if (eventName === "done") {
            const adapted = adaptPlan(data as ApiPlannerResponse, message);
            skipPersistRef.current = true;
            setResult(adapted);
            setOriginalResult(JSON.parse(JSON.stringify(adapted)));
            setSource("live");
            const newId = (data as any)?.data?.itineraryId ?? null;
            setItineraryId(newId);
            saveActiveTripProgress({
              plan: adapted,
              prompt: message,
              phase: "done",
              itineraryId: newId,
              userId: user?.id,
              guestToken: (data as any)?.data?.guestToken ?? null,
            });
            setSaveState("idle");
            setShareInfo(newId ? { isPublic: false, shareUrl: null } : null);
            setShareMsg(null);
            setConfirmedSave(false);
            setConfirmSaveNotice(null);
          } else if (eventName === "error") {
            const errorMessage = data?.message ?? "Lỗi không xác định từ server";
            const missingDestinationData = errorMessage.includes("Chưa có dữ liệu địa điểm");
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
        }
      }
    } catch (err: any) {
      // Fallback: dùng /planner/generate cũ nếu SSE lỗi
      console.warn("[SSE] Stream failed, falling back to /planner/generate:", err);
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
          guestToken: res.data.guestToken ?? null,
        });
        setSaveState("idle");
        setShareInfo(newId ? { isPublic: false, shareUrl: null } : null);
        setShareMsg(null);
        setConfirmedSave(false);
        setConfirmSaveNotice(null);
      } catch (fallbackErr: any) {
        const payload = fallbackErr?.payload as ClarificationInfo | undefined;
        if (
          payload &&
          (payload.code === "MISSING_DAYS" ||
            payload.code === "MISSING_CITY" ||
            payload.code === "MISSING_DESTINATION_AND_DAYS" ||
            payload.code === "EXCEEDED_MAX_DAYS" ||
            payload.code === "UNSUPPORTED_CITY" ||
            payload.code?.startsWith("AMBIGUOUS_"))
        ) {
          setClarification(payload);
          setPhase("idle");
          return;
        }
        const errorMessage =
          fallbackErr instanceof Error ? fallbackErr.message : "lỗi không xác định";
        const missingDestinationData = errorMessage.includes("Chưa có dữ liệu địa điểm");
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

        // Tự động sắp xếp lại theo thứ tự thời gian tăng dần
        newItems.sort((a, b) => {
          const tA = parseTimeToMinutes(a.time);
          const tB = parseTimeToMinutes(b.time);
          if (tA == null && tB == null) return 0;
          if (tA == null) return 1;
          if (tB == null) return -1;
          return tA - tB;
        });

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

      const recalcedDays = recalcRoutes(newDays, [dayIndex]);

      triggerHighlightActivity({
        id: updatedActivity.id,
        title: updatedActivity.title,
        dayIndex,
      });

      return {
        ...prev,
        days: recalcedDays,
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

  const handleDeleteDay = (dayIndex: number) => {
    setResult((prev) => {
      if (!prev || prev.days.length <= 1) return prev;
      const oldNights = Math.max(1, prev.days.length - 1);
      const remainingRaw = prev.days
        .filter((d) => d.dayIndex !== dayIndex)
        .map((d, idx) => ({ ...d, dayIndex: idx + 1 }));

      // Ngày cuối cùng mới không cần lưu trú đêm 22:00
      const remaining = remainingRaw.map((d, idx) => {
        if (idx !== remainingRaw.length - 1) return d;
        const filteredItems = d.items.filter(
          (it) => !it.costIncludedInAccommodation && it.type !== "HOTEL",
        );
        return filteredItems.length === d.items.length ? d : { ...d, items: filteredItems };
      });

      const newNights = Math.max(0, remaining.length - 1);
      const hotelPerNight =
        prev.hotel?.avgPriceVnd ??
        prev.accommodation?.hotel?.avgPriceVnd ??
        (prev.hotelCost ? Math.round(prev.hotelCost / oldNights) : 0);
      const newHotelCost = hotelPerNight * newNights;

      const newActivitiesCost = remaining.reduce((sum, d) => sum + (d.estimatedCostVnd || 0), 0);
      const newTotalCost = newActivitiesCost + newHotelCost;
      const targetBudget = prev.budgetSummary.totalBudgetVnd;
      const isOver = targetBudget > 0 && newTotalCost > targetBudget;

      const recalcedDays = recalcRoutes(remaining, remaining.map((d) => d.dayIndex));

      // Đồng bộ lên server nếu có itineraryId
      if (itineraryId) {
        apiFetch(`/trips/${itineraryId}`, {
          method: "PUT",
          json: {
            days: recalcedDays.length,
            plan: toPlanPayload({ ...prev, days: recalcedDays, hotelCost: newHotelCost }),
          },
        }).catch((e) => console.warn("Lỗi sync xóa ngày lên server:", e));
      }

      setNotice(`Đã xóa Ngày ${dayIndex} khỏi lịch trình. Lịch trình còn ${recalcedDays.length} ngày (${newNights} đêm).`);
      setTimeout(() => setNotice(null), 4000);

      return {
        ...prev,
        days: recalcedDays,
        intent: { ...prev.intent, days: recalcedDays.length },
        hotelCost: newHotelCost,
        accommodation: prev.accommodation
          ? {
              ...prev.accommodation,
              nights: newNights,
              estimatedCostVnd: newHotelCost,
            }
          : prev.accommodation,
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

      const recalcedDays = recalcRoutes(newDays, [dayIndex]);

      return {
        ...prev,
        days: recalcedDays,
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

        // Tự động sắp xếp lại theo thứ tự thời gian tăng dần
        newItems.sort((a, b) => {
          const tA = parseTimeToMinutes(a.time);
          const tB = parseTimeToMinutes(b.time);
          if (tA == null && tB == null) return 0;
          if (tA == null) return 1;
          if (tB == null) return -1;
          return tA - tB;
        });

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

      const recalcedDays = recalcRoutes(newDays, [dayIndex]);

      triggerHighlightActivity({
        id: newActivity.id,
        title: newActivity.title,
        dayIndex,
      });

      return {
        ...prev,
        days: recalcedDays,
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

  const handleReorderActivities = (dayIndex: number, newItems: Activity[]) => {
    setResult((prev) => {
      if (!prev) return prev;
      // Tự động tính toán lại mốc thời gian phù hợp theo thứ tự mới sau khi kéo thả
      const timedItems = recalculateActivityTimes(newItems);
      const newDays = prev.days.map((day) => {
        if (day.dayIndex !== dayIndex) return day;
        const newEstimatedCost = timedItems.reduce(
          (sum, it) => sum + (it.costIncludedInAccommodation ? 0 : (it.costVnd || 0)),
          0
        );
        return { ...day, items: timedItems, estimatedCostVnd: newEstimatedCost };
      });

      const newActivitiesCost = newDays.reduce((sum, d) => sum + (d.estimatedCostVnd || 0), 0);
      const newTotalCost = newActivitiesCost + (prev.hotelCost || 0);
      const targetBudget = prev.budgetSummary.totalBudgetVnd;
      const isOver = newTotalCost > targetBudget;

      // Cập nhật route info cho ngày vừa reorder
      const recalcedDays = recalcRoutes(newDays, [dayIndex]);

      return {
        ...prev,
        days: recalcedDays,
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

  /**
   * Di chuyển một hoạt động từ ngày này sang ngày khác.
   * fromDayIndex/toDayIndex là dayIndex (1-based) của ngày nguồn và ngày đích.
   */
  const handleMoveActivityToDay = (
    fromDayIndex: number,
    fromIndex: number,
    toDayIndex: number,
    toIndex: number
  ) => {
    setResult((prev) => {
      if (!prev) return prev;
      const fromDay = prev.days.find((d) => d.dayIndex === fromDayIndex);
      const toDay = prev.days.find((d) => d.dayIndex === toDayIndex);
      if (!fromDay || !toDay) return prev;

      const movedItem = fromDay.items[fromIndex];
      if (!movedItem) return prev;

      const sourceItems = fromDay.items.filter((_, i) => i !== fromIndex);
      const targetItems = [...toDay.items];
      const safeIndex = Math.min(toIndex, targetItems.length);
      targetItems.splice(safeIndex, 0, movedItem);

      // Tự động tính toán lại mốc thời gian phù hợp theo thứ tự mới cho cả ngày nguồn và ngày đích
      const recalcedSourceItems = recalculateActivityTimes(sourceItems);
      const recalcedTargetItems = recalculateActivityTimes(targetItems);

      const newDays = prev.days.map((day) => {
        if (day.dayIndex === fromDayIndex) {
          const newCost = recalcedSourceItems.reduce(
            (sum, it) => sum + (it.costIncludedInAccommodation ? 0 : (it.costVnd || 0)),
            0
          );
          return { ...day, items: recalcedSourceItems, estimatedCostVnd: newCost };
        }
        if (day.dayIndex === toDayIndex) {
          const newCost = recalcedTargetItems.reduce(
            (sum, it) => sum + (it.costIncludedInAccommodation ? 0 : (it.costVnd || 0)),
            0
          );
          return { ...day, items: recalcedTargetItems, estimatedCostVnd: newCost };
        }
        return day;
      });

      const newActivitiesCost = newDays.reduce((sum, d) => sum + (d.estimatedCostVnd || 0), 0);
      const newTotalCost = newActivitiesCost + (prev.hotelCost || 0);
      const targetBudget = prev.budgetSummary.totalBudgetVnd;
      const isOver = newTotalCost > targetBudget;

      // Cập nhật route info cho cả ngày nguồn và ngày đích
      const recalcedDays2 = recalcRoutes(newDays, [fromDayIndex, toDayIndex]);

      return {
        ...prev,
        days: recalcedDays2,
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

  const handleRenameTrip = () => {
    const nextTitle = titleDraft.trim();
    if (!nextTitle) return;
    setResult((prev) => (prev ? { ...prev, title: nextTitle } : prev));
    setIsEditingTitle(false);
  };

  const [chatResetTrigger, setChatResetTrigger] = useState(0);

  const handleResetOriginal = () => {
    if (originalResult) {
      const restored = JSON.parse(JSON.stringify(originalResult));
      setResult(restored);
      setChatResetTrigger((prev) => prev + 1);
      saveActiveTripProgress({
        plan: restored,
        prompt: message,
        phase: "done",
        itineraryId: itineraryId ?? undefined,
        userId: user?.id,
      });
      if (itineraryId) {
        apiFetch(`/trips/${itineraryId}`, {
          method: "PUT",
          json: {
            title: restored.title,
            city: restored.intent.city,
            days: restored.intent.days,
            people: restored.intent.people,
            budgetCapVnd: restored.budgetSummary?.totalBudgetVnd,
            plan: toPlanPayload(restored),
          },
        }).catch((e) => console.warn("Lỗi sync khôi phục bản gốc lên server:", e));
      }
      setNotice("Đã khôi phục về lịch trình gốc do AI tạo ban đầu.");
      setTimeout(() => setNotice(null), 4000);
    }
  };

  /** Xác nhận lưu lịch trình vào chuyến đi của tôi (Cơ sở dữ liệu) */
  async function handleConfirmSave() {
    if (!result || !itineraryId) {
      setConfirmSaveNotice("Lịch trình chưa có mã đồng bộ. Hãy tạo lại lịch trình thay vì lưu thành một bản thứ hai.");
      return;
    }
    setIsConfirmingSave(true);
    setConfirmSaveNotice(null);
    try {
      await apiFetch(`/trips/${itineraryId}`, {
        method: "PUT",
        json: {
          title: result.title,
          city: result.intent.city,
          days: result.days.length,
          people: result.intent.people,
          budgetCapVnd: result.budgetSummary.totalBudgetVnd,
          plan: toPlanPayload(result),
        },
      });

      setConfirmedSave(true);
      setSaveState("saved");
      setConfirmSaveNotice(
        user
          ? "Đã lưu lịch trình thành công vào Chuyến đi của tôi!"
          : "Đã lưu lịch trình trên trình duyệt! Bạn hãy đăng nhập để đồng bộ vĩnh viễn vào tài khoản."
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

  /** Bật/tắt chia sẻ công khai */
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
        setShareMsg("Đã bật chia sẻ công khai — liên kết đã được sao chép vào bộ nhớ tạm!");
      } else {
        setShareMsg("Đã chuyển về riêng tư — liên kết chia sẻ đã tắt.");
      }
    } catch (err) {
      const status = (err as { status?: number }).status;
      setShareMsg(
        status === 401
          ? "Bạn vui lòng đăng nhập để sử dụng tính năng chia sẻ lịch trình."
          : err instanceof Error
            ? err.message
            : "Không thay đổi được trạng thái chia sẻ."
      );
    }
  }

  /** Chat sidebar áp edit xong → thay result bằng bản mới nhất từ DB (vẫn giữ nguyên originalResult để có thể khôi phục) */
  const handleTripUpdated = (trip: ApiTrip) => {
    const adapted = hydrateFromTrip(trip);
    skipPersistRef.current = true;
    setResult(adapted);
    setSaveState("idle");
  };

  const stats = useMemo<StatItem[]>(() => buildStats(result), [result]);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <SiteHeader active="/" />

      {/* ============ Hero Section ============ */}
      <section className="relative overflow-hidden border-b border-slate-200 bg-white">
        {/* Nền gradient hiện đại */}
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.4]"
          aria-hidden="true"
          style={{
            backgroundImage:
              "radial-gradient(circle at 18% 25%, #c7d2fe 0, transparent 40%), radial-gradient(circle at 82% 15%, #fde68a 0, transparent 35%)",
          }}
        />

        <div className="relative mx-auto max-w-4xl px-4 py-12 sm:px-6 sm:py-16">
          <div className="text-center">
            <span className="inline-flex items-center gap-2 rounded-full border border-brand-200 bg-brand-50/90 px-3.5 py-1 text-xs font-semibold text-brand-700 shadow-2xs">
              <IconSparkles size={14} className="text-brand-600" />
              Dự án Công nghệ Thông tin: Trợ lý AI Lập kế hoạch du lịch
            </span>

            <h1 className="mt-4 text-3xl font-extrabold leading-tight tracking-tight text-slate-900 sm:text-4xl md:text-5xl">
              Lên lịch trình du lịch thông minh cùng AI
            </h1>

            <p className="mx-auto mt-3 max-w-2xl text-[15px] leading-relaxed text-slate-600 sm:text-base">
              Nhập điểm đến, thời gian và sở thích của bạn bằng ngôn ngữ tự nhiên.
              Hệ thống sẽ xây dựng hành trình bám sát dữ liệu thực tế và hỗ trợ tinh chỉnh tức thì.
            </p>
          </div>

          {/* Khung nhập liệu thông minh */}
          <div className="mx-auto mt-7 max-w-3xl">
            <div className="card p-4 sm:p-5 shadow-lift border-slate-200">
              {/* Kịch bản du lịch mẫu */}
              <div className="mb-3 flex items-center gap-1.5 overflow-x-auto pb-1.5 no-scrollbar text-xs">
                <span className="shrink-0 text-slate-500 font-semibold mr-1 flex items-center gap-1">
                  <IconSparkles size={13} className="text-brand-600" /> Kịch bản mẫu:
                </span>
                {SCENARIO_PROMPTS.map((sc) => (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => setMessage(sc.prompt)}
                    className={`shrink-0 rounded-full border px-2.5 py-1 text-[11.5px] font-semibold transition-all ${
                      message === sc.prompt
                        ? "border-brand-500 bg-brand-50 text-brand-700 shadow-2xs"
                        : "border-slate-200 bg-slate-50/80 text-slate-700 hover:border-slate-300 hover:bg-white"
                    }`}
                    title={sc.prompt}
                  >
                    {sc.badge}
                  </button>
                ))}
              </div>

              <div className="mb-2 flex items-center justify-between text-xs text-slate-500">
                <span className="flex items-center gap-1.5 font-medium text-slate-700">
                  <span className="text-brand-600">✨</span>
                  Nhập tự do theo cách của bạn:
                </span>
                <span className="hidden sm:inline-block text-slate-500">
                  Ctrl + Enter để tạo nhanh
                </span>
              </div>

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
                placeholder="Ví dụ: Đà Lạt 3 ngày 2 đêm, 2 người, ngân sách 5 triệu, thích cà phê chill ngắm đồi thông và săn mây Cầu Đất..."
                className="w-full resize-none border-0 bg-transparent px-1 py-1 text-[15px] leading-relaxed text-slate-800 outline-none placeholder:text-slate-400"
              />

              {/* Các thẻ chọn nhanh gợi ý */}
              <div className="border-t border-slate-100 pt-3 pb-1 space-y-2.5 text-xs">
                {/* 1. Điểm đến */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-slate-500 font-medium mr-1 flex items-center gap-1">
                    <IconPin size={12} /> Điểm đến:
                  </span>
                  {QUICK_OPTIONS.cities.map((c) => {
                    const isCurrent = currentCity === c;
                    return (
                      <button
                        key={c}
                        type="button"
                        onClick={() => handleSmartInsert("city", c)}
                        className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-all ${
                          isCurrent
                            ? "border-brand-600 bg-brand-600 text-white shadow-2xs ring-2 ring-brand-500/20"
                            : "border-slate-200 bg-slate-50/80 text-slate-700 hover:bg-brand-50 hover:border-brand-200 hover:text-brand-700"
                        }`}
                      >
                        {c}
                      </button>
                    );
                  })}
                </div>

                {/* 2. Gợi ý điểm nhấn & đặc sản động theo thành phố */}
                {currentCity && CITY_CONTEXT_TAGS[currentCity] && (
                  <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-brand-200/80 bg-gradient-to-r from-brand-50/90 via-amber-50/40 to-white p-2.5 shadow-2xs">
                    <span className="text-brand-800 font-semibold mr-1 flex items-center gap-1 text-[11.5px]">
                      ✨ Điểm nhấn tại {currentCity}:
                    </span>
                    {CITY_CONTEXT_TAGS[currentCity].map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => handleSmartInsert("interest", tag)}
                        className="rounded-lg border border-brand-200 bg-white hover:bg-brand-600 hover:text-white px-2.5 py-1 text-brand-900 font-medium transition-all text-xs shadow-2xs"
                      >
                        {tag}
                      </button>
                    ))}
                  </div>
                )}

                {/* 3. Thời gian */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-slate-500 font-medium mr-1 flex items-center gap-1">
                    <IconCalendar size={12} /> Thời gian:
                  </span>
                  {QUICK_OPTIONS.days.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => handleSmartInsert("days", d)}
                      className="rounded-lg border border-slate-200 bg-slate-50/80 hover:bg-brand-50 hover:border-brand-200 hover:text-brand-700 px-2.5 py-1 text-slate-700 font-medium transition-all"
                    >
                      {d}
                    </button>
                  ))}
                </div>

                {/* 4. Số người */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-slate-500 font-medium mr-1 flex items-center gap-1">
                    <IconUsers size={12} /> Số người:
                  </span>
                  {QUICK_OPTIONS.people.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => handleSmartInsert("people", p)}
                      className="rounded-lg border border-slate-200 bg-slate-50/80 hover:bg-brand-50 hover:border-brand-200 hover:text-brand-700 px-2.5 py-1 text-slate-700 font-medium transition-all"
                    >
                      {p}
                    </button>
                  ))}
                </div>

                {/* 5. Sở thích chung */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-slate-500 font-medium mr-1 flex items-center gap-1">
                    <IconTag size={12} /> Sở thích:
                  </span>
                  {QUICK_OPTIONS.interests.map((it) => (
                    <button
                      key={it}
                      type="button"
                      onClick={() => handleSmartInsert("interest", it)}
                      className="rounded-lg border border-slate-200 bg-slate-50/80 hover:bg-brand-50 hover:border-brand-200 hover:text-brand-700 px-2.5 py-1 text-slate-700 font-medium transition-all"
                    >
                      {it}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${
                    source === "live"
                      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                      : "border-amber-200 bg-amber-50 text-amber-700"
                  }`}
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
                  {source === "live" ? "Dữ liệu thời gian thực" : "Kết quả mẫu"}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-600">
                  {result ? `${result.intent.days} ngày` : "Chưa có lịch trình"}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-600">
                  {result ? `${countActivities(result.days)} hoạt động` : "0 hoạt động"}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-600">
                  {result ? formatVND(result.budgetSummary.totalBudgetVnd) : "Ngân sách tùy chỉnh"}
                </span>
              </div>

              {/* Toolbar hành động submit */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 mt-1">
                <span className="text-xs text-slate-500" aria-live="polite">
                  {phase === "loading"
                    ? "Đang suy luận và tối ưu lịch trình…"
                    : "Hệ thống bám sát dữ liệu thực tế tại các thành phố"}
                </span>

                <div className="flex items-center gap-2">
                  {phase === "done" && (
                    <button
                      type="button"
                      onClick={reset}
                      className="btn btn-secondary !px-3.5 !py-2 text-xs sm:text-sm inline-flex items-center gap-1.5"
                      title="Xóa tiến trình hiện tại và làm mới"
                    >
                      <IconTrash size={15} />
                      Bắt đầu lại
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setIsManualModalOpen(true)}
                    className="btn btn-secondary !px-4 !py-2.5 inline-flex items-center gap-1.5 font-semibold text-xs sm:text-sm hover:border-brand-300 hover:text-brand-700 transition-all shadow-2xs"
                    title="Tự chọn điểm đến và số ngày để tự sắp xếp lịch trình thủ công không cần AI"
                  >
                    <IconEdit size={16} />
                    Tự tạo thủ công
                  </button>
                  <button
                    onClick={handleSubmit}
                    disabled={phase === "loading" || !message.trim()}
                    className="btn btn-primary !px-5 !py-2.5 shadow-sm hover:shadow-md"
                  >
                    {phase === "loading" ? (
                      <>
                        <Spinner className="h-4 w-4" />
                        Đang tạo lịch trình…
                      </>
                    ) : phase === "done" ? (
                      <>
                        <IconSparkles size={16} />
                        Tạo lại lịch trình
                      </>
                    ) : (
                      <>
                        <IconSparkles size={16} />
                        Tạo lịch trình AI
                        <IconArrowRight size={16} />
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>

            {/* Hộp Clarification thông minh khi thiếu thông tin */}
            {clarification && (
              <div
                role="status"
                className="card mt-4 animate-fade-up border-brand-200 bg-brand-50/90 p-5 shadow-sm"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand-600 text-white shadow-sm">
                      <IconSparkles size={17} />
                    </span>
                    <div>
                      <p className="text-[15px] font-semibold text-brand-950">
                        {clarification.code === "UNSUPPORTED_CITY"
                          ? "Điểm đến chưa có dữ liệu"
                          : clarification.code === "AMBIGUOUS_DESTINATIONS"
                          ? "Làm rõ điểm đến (Nhiều lựa chọn)"
                          : clarification.code === "AMBIGUOUS_DAYS"
                          ? "Làm rõ thời gian chuyến đi"
                          : clarification.code === "AMBIGUOUS_PEOPLE"
                          ? "Làm rõ số lượng thành viên"
                          : clarification.code === "AMBIGUOUS_INPUT"
                          ? "Yêu cầu có nhiều lựa chọn mâu thuẫn"
                          : `Cần thêm thông tin: ${clarification.ask_user}`}
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-brand-700">
                        {clarification.code === "UNSUPPORTED_CITY" || clarification.code.startsWith("AMBIGUOUS_")
                          ? clarification.ask_user
                          : clarification.missing_fields?.includes("city") &&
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
                          "Phú Quốc",
                          "Sa Pa",
                          "Hà Nội",
                          "TP. Hồ Chí Minh",
                          "Ninh Bình",
                          "Quy Nhơn",
                          "Hạ Long",
                          "Vũng Tàu",
                          "Cần Thơ",
                          "Nha Trang",
                          "Hội An",
                          "Huế",
                        ]
                      ).map((c) => (
                        <button
                          key={c}
                          onClick={() => {
                            if (clarification.code === "UNSUPPORTED_CITY" && clarification.unsupported_city) {
                              const oldCity = clarification.unsupported_city;
                              const escaped = oldCity.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
                              const regex = new RegExp(`(?:đi|đến|tại|ở|du lịch)?\\s*${escaped}`, "gi");
                              setMessage((prev) => {
                                if (new RegExp(escaped, "i").test(prev)) {
                                  return prev.replace(regex, `đi ${c}`).replace(new RegExp(escaped, "gi"), c);
                                }
                                return `${prev.trim()} đi ${c}`;
                              });
                            } else if (clarification.code.startsWith("AMBIGUOUS_") || clarification.detected_entities?.cities?.length) {
                              const oldCities = clarification.detected_entities?.cities || clarification.suggestions?.cities || [];
                              setMessage((prev) => {
                                let cleaned = prev;
                                for (const oc of oldCities) {
                                  if (oc.toLowerCase() !== c.toLowerCase()) {
                                    const reg = new RegExp(`(?:,\\s*)?\\b${oc.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b(?:\\s*,)?`, "gi");
                                    cleaned = cleaned.replace(reg, " ");
                                  }
                                }
                                cleaned = cleaned.replace(/\s*,\s*,+/g, ", ").replace(/\s+/g, " ").trim();
                                if (!new RegExp(`\\b${c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(cleaned)) {
                                  cleaned = `Đi ${c}, ${cleaned}`;
                                }
                                return cleaned;
                              });
                            } else {
                              setMessage((prev) => `${prev.trim()} đi ${c}`);
                            }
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
                          className="rounded-full border border-brand-200 bg-white px-3 py-1 text-xs font-medium text-brand-800 shadow-2xs transition-all hover:border-brand-400 hover:bg-brand-100"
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
                            if (clarification.code.startsWith("AMBIGUOUS_") || clarification.detected_entities?.days?.length) {
                              setMessage((prev) => {
                                let cleaned = prev;
                                const dayPatterns = [
                                  /\b\d+\s*ngày\s*\d+\s*đêm\b/gi,
                                  /\b\d+\s*ngày\b/gi,
                                  /\b\d+\s*ngay\b/gi,
                                ];
                                for (const pat of dayPatterns) {
                                  cleaned = cleaned.replace(pat, " ");
                                }
                                cleaned = cleaned.replace(/\s*,\s*,+/g, ", ").replace(/\s+/g, " ").trim();
                                return `${cleaned}, ${d}`;
                              });
                            } else {
                              setMessage((prev) => `${prev.trim()} ${d}`);
                            }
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
                          className="rounded-full border border-brand-200 bg-white px-3 py-1 text-xs font-medium text-brand-800 shadow-2xs transition-all hover:border-brand-400 hover:bg-brand-100"
                        >
                          ⏱️ {d}
                        </button>
                      ))}
                    </div>
                  )}

                  {clarification.missing_fields?.includes("people") && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-semibold text-slate-500 mr-1">
                        Số người:
                      </span>
                      {(
                        clarification.suggestions?.people || [
                          "1 người",
                          "2 người",
                          "4 người",
                          "Gia đình",
                        ]
                      ).map((p) => (
                        <button
                          key={p}
                          onClick={() => {
                            const oldPeople = clarification.detected_entities?.people || clarification.suggestions?.people || [];
                            setMessage((prev) => {
                              let cleaned = prev;
                              for (const op of oldPeople) {
                                if (op.toLowerCase() !== p.toLowerCase()) {
                                  const reg = new RegExp(`(?:,\\s*)?\\b${op.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b(?:\\s*,)?`, "gi");
                                  cleaned = cleaned.replace(reg, " ");
                                }
                              }
                              cleaned = cleaned.replace(/\s*,\s*,+/g, ", ").replace(/\s+/g, " ").trim();
                              if (!cleaned.toLowerCase().includes(p.toLowerCase())) {
                                cleaned = `${cleaned}, ${p}`;
                              }
                              return cleaned;
                            });
                            setClarification((prev) => {
                              if (!prev) return null;
                              const rem = prev.missing_fields.filter((f) => f !== "people");
                              if (rem.length === 0) return null;
                              return {
                                ...prev,
                                missing_fields: rem,
                                ask_user: "Vui lòng chọn tiếp các thông tin còn lại:",
                              };
                            });
                          }}
                          className="rounded-full border border-brand-200 bg-white px-3 py-1 text-xs font-medium text-brand-800 shadow-2xs transition-all hover:border-brand-400 hover:bg-brand-100"
                        >
                          👥 {p}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Ví dụ điền nhanh mẫu */}
            <div className="mt-5 text-center">
              <p className="text-xs font-medium text-slate-500 mb-2">
                Hoặc thử các câu lệnh mẫu thực tế:
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                {EXAMPLE_PROMPTS.slice(0, 3).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setMessage(p)}
                    className="rounded-full border border-slate-200 bg-white px-3.5 py-1 text-xs font-medium text-slate-600 shadow-2xs transition-all hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700"
                  >
                    "{p.length > 55 ? p.slice(0, 55) + "…" : p}"
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ============ Trạng thái loading ============ */}
      {phase === "loading" && (
        streamSteps.length > 0
          ? <StreamProgress steps={streamSteps} />
          : <LoadingPanel message={message} />
      )}

      {/* ============ Thông báo lỗi / không có dữ liệu ============ */}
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

      {/* ============ Khu vực hiển thị kết quả ============ */}
      {phase === "done" && result && (
        <section id="result" className="mx-auto max-w-6xl px-4 py-8 sm:px-6 flex-1">
          {/* Action Toolbar hợp nhất: Trạng thái, Lưu, Chia sẻ, In ấn, Mới */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs mb-6">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="eyebrow flex items-center gap-1.5 text-brand-600">
                    <IconSparkles size={13} /> Hành trình được đề xuất
                  </span>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                      source === "live"
                        ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                        : "border-accent-200 bg-accent-50 text-accent-700"
                    }`}
                  >
                    {source === "live" ? "Dữ liệu thực từ Pipeline" : "Dữ liệu mẫu"}
                  </span>
                </div>
                <div className="mt-1 flex items-center gap-2">
                  {isEditingTitle ? (
                    <form onSubmit={(e) => { e.preventDefault(); handleRenameTrip(); }} className="flex items-center gap-2">
                      <input autoFocus value={titleDraft} onChange={(e) => setTitleDraft(e.target.value)} aria-label="Tên lịch trình" className="w-full max-w-xl rounded-lg border border-brand-300 px-2 py-1 text-2xl font-bold tracking-tight text-slate-900 outline-none focus:ring-2 focus:ring-brand-200 sm:text-3xl" />
                      <button type="submit" className="rounded-lg bg-brand-600 px-2 py-1 text-xs font-semibold text-white">Lưu</button>
                      <button type="button" onClick={() => setIsEditingTitle(false)} className="text-xs text-slate-500">Hủy</button>
                    </form>
                  ) : (
                    <>
                      <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{result.title}</h1>
                      <button type="button" onClick={() => { setTitleDraft(result.title); setIsEditingTitle(true); }} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-brand-600" title="Đổi tên lịch trình" aria-label="Đổi tên lịch trình"><IconEdit size={16} /></button>
                    </>
                  )}
                </div>
              </div>

              {/* Nhóm nút hành động thống nhất */}
              <div className="flex flex-wrap items-center gap-2">
                {/* Nút Chia sẻ link */}
                {source === "live" && itineraryId && (
                  <button
                    type="button"
                    onClick={handleToggleShare}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                      shareInfo?.isPublic
                        ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                        : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
                    }`}
                    title="Bật/tắt chế độ chia sẻ công khai"
                  >
                    <IconLink size={14} />
                    {shareInfo?.isPublic ? "Đang chia sẻ (Bấm tắt)" : "Chia sẻ link"}
                  </button>
                )}

                {/* Nút Xác nhận lưu */}
                <button
                  type="button"
                  onClick={handleConfirmSave}
                  disabled={isConfirmingSave}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition-all shadow-2xs ${
                    confirmedSave
                      ? "bg-emerald-600 text-white hover:bg-emerald-700"
                      : "bg-brand-600 text-white hover:bg-brand-700 hover:shadow-sm"
                  }`}
                >
                  {isConfirmingSave ? (
                    <>
                      <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                      Đang lưu...
                    </>
                  ) : confirmedSave ? (
                    <>
                      <IconCheck size={15} />
                      Đã lưu vào Chuyến đi
                    </>
                  ) : (
                    <>
                      <IconBookmark size={15} />
                      Đồng bộ chuyến đi
                    </>
                  )}
                </button>

                {/* Tạo mới */}
                <button
                  type="button"
                  onClick={reset}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors"
                  title="Tạo lịch trình mới"
                >
                  <IconPlus size={14} />
                  Mới
                </button>
              </div>
            </div>

            {/* Thông báo phản hồi lưu hoặc chia sẻ */}
            {(confirmSaveNotice || shareMsg || saveState !== "idle") && (
              <div className="mt-3.5 pt-3.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2">
                  {confirmedSave && (
                    <span className="flex items-center gap-1 text-emerald-700 font-medium">
                      <IconCheck size={14} /> {confirmSaveNotice}
                    </span>
                  )}
                  {shareMsg && (
                    <span className="text-slate-600 bg-slate-100 px-2.5 py-1 rounded-md">
                      {shareMsg}
                    </span>
                  )}
                  {saveState === "saving" && (
                    <span className="text-slate-500">Đang lưu thay đổi trực tiếp…</span>
                  )}
                  {saveState === "saved" && !confirmSaveNotice && (
                    <span className="text-emerald-600 font-medium">✓ Đã đồng bộ thay đổi</span>
                  )}
                </div>

                {confirmedSave && (
                  <Link
                    href="/my-trips"
                    className="font-bold text-brand-600 hover:text-brand-700 underline"
                  >
                    Xem trong Chuyến đi của tôi →
                  </Link>
                )}
              </div>
            )}
          </div>

          {/* Result Header & Chip Thông số */}
          <ResultHeader result={result} />

          {/* Grid Layout: Timeline/Map (2/3) + AI Chat Sidebar (1/3) */}
          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="lg:col-span-2 space-y-5">
              {/* Thẻ Ngân sách */}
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
                <div className="rounded-xl border border-brand-200 bg-brand-50/60 p-4 shadow-2xs">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center gap-1 rounded-md bg-brand-600 px-2 py-0.5 text-[11px] font-semibold text-white">
                          🏨 Nơi lưu trú
                        </span>
                        {result.accommodation?.distanceToAnchorKm != null && (
                          <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                            📍 Cách {result.accommodation.anchorName || "điểm neo"}{" "}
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
                        <span className="inline-block rounded-lg border border-brand-200 bg-white px-3 py-1 text-xs font-bold tabular-nums text-brand-700 shadow-2xs">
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

              {/* Thuyết minh câu chuyện hành trình từ AI Storyteller */}
              {result.overviewStory && (
                <div className="card relative overflow-hidden border-brand-200 bg-gradient-to-r from-brand-50/90 via-sky-50/70 to-emerald-50/80 p-5 shadow-xs">
                  <div className="flex items-start gap-3.5">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-600 to-brand-800 text-white shadow-sm">
                      <IconSparkles size={20} />
                    </span>
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center gap-1 rounded-full bg-brand-100/90 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-brand-800">
                          ✨ Thuyết minh hành trình AI
                        </span>
                        <span className="text-xs text-slate-500 font-medium">May đo theo phong cách {result.intent.vibe}</span>
                      </div>
                      <p className="mt-2 text-sm leading-relaxed text-slate-800 font-medium italic">
                        &ldquo;{result.overviewStory}&rdquo;
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Thanh chuyển chế độ xem: Timeline / Bản đồ */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-bold tracking-tight text-slate-900">
                    Lịch trình chi tiết từng ngày
                  </h2>
                  {originalResult && (
                    <button
                      onClick={async () => {
                        const confirmed = await confirmModal({
                          title: "Khôi phục lịch trình ban đầu",
                          message: "Mọi thay đổi bạn đã chỉnh sửa (thêm/xóa điểm, đổi giờ, sửa ngày) sẽ được hoàn tác về bản kế hoạch ban đầu do AI tạo.",
                          type: "warning",
                          confirmText: "Khôi phục",
                          cancelText: "Hủy bỏ",
                        });
                        if (confirmed) {
                          handleResetOriginal();
                        }
                      }}
                      className="group inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:border-brand-300 hover:text-brand-600 hover:bg-brand-50/50 transition-all shadow-2xs"
                      title="Khôi phục về lịch trình gốc do AI sinh ban đầu"
                    >
                      <svg className="h-3 w-3 text-slate-400 group-hover:text-brand-600 transition-colors" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                        <path d="M3 3v5h5" />
                      </svg>
                      Khôi phục bản gốc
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

              {/* View Timeline hoặc Bản đồ */}
              <div className="mt-2">
                <div className={tab === "timeline" ? "block" : "hidden"}>
                  <ItineraryTimeline
                    days={result.days}
                    city={result.intent.city}
                    highlightedActivity={highlightedActivity}
                    onUpdateActivity={handleUpdateActivity}
                    onDeleteActivity={handleDeleteActivity}
                    onDeleteDay={handleDeleteDay}
                    onAddActivity={handleAddActivity}
                    onReorderActivities={handleReorderActivities}
                    onMoveActivityToDay={handleMoveActivityToDay}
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

              {/* Báo cáo kiểm định AI & Số liệu Pipeline (Dành cho hội đồng & kiểm thử) */}
              <div className="mt-8 border-t border-slate-200/80 pt-6">
                <button
                  type="button"
                  onClick={() => setShowEngineDetails((v) => !v)}
                  className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 text-left transition-colors hover:bg-slate-50 shadow-2xs"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-brand-600">
                      <IconShield size={16} />
                    </span>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        Báo cáo kiểm định AI &amp; Số liệu Pipeline
                      </h3>
                      <p className="text-xs text-slate-500">
                        Chi tiết đo lường 6 bước pipeline, tỉ lệ tự động hóa của LLM và quy tắc chống ảo giác
                      </p>
                    </div>
                  </div>
                  <span className="flex items-center gap-1 text-xs font-semibold text-brand-600">
                    {showEngineDetails ? "Thu gọn" : "Xem chi tiết"}
                    {showEngineDetails ? (
                      <IconChevronUp size={15} />
                    ) : (
                      <IconChevronDown size={15} />
                    )}
                  </span>
                </button>

                {showEngineDetails && (
                  <div className="mt-3 animate-fade-up">
                    <EnginePanel
                      stats={stats}
                      unmet={result.unmetRequirements}
                      errors={result.validationErrors}
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Cột phải (1/3): Khung AI Chat tinh chỉnh */}
            <div className="lg:col-span-1">
              <div className="sticky top-20">
                <AIChatSidebar
                  itineraryId={source === "live" ? itineraryId : null}
                  onTripUpdated={handleTripUpdated}
                  onHighlightActivity={triggerHighlightActivity}
                  resetTrigger={chatResetTrigger}
                />
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ============ Cách hoạt động & Kiến trúc Multi-Agent ============ */}
      <PipelinePanel />

      {/* Modal tự tạo lịch trình thủ công */}
      <CreateTripModal
        isOpen={isManualModalOpen}
        onClose={() => setIsManualModalOpen(false)}
        onCreated={handleManualTripCreated}
        initialCity={prefilledCity}
      />

      {/* ============ Footer chuyên nghiệp ============ */}
      <Footer />
    </div>
  );
}

/* ------------------------------------------------------------
   Các thành phần phụ trợ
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
          Hệ thống đang truy xuất Candidate Pool từ cơ sở dữ liệu và tối ưu hóa tuyến đường di chuyển. Quá trình này diễn ra trong vài giây...
        </p>
      </div>
    </section>
  );
}

function ResultHeader({
  result,
}: {
  result: PlannerResult;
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
      value: `${result.intent.days} ngày ${Math.max(result.intent.days - 1, 0)} đêm`,
    },
    {
      icon: <IconUsers size={13} />,
      label: "Số người",
      value: `${result.intent.people} người`,
    },
    {
      icon: <IconWallet size={13} />,
      label: "Tổng dự toán",
      value: formatVND(result.budgetSummary.estimatedTotalCostVnd),
    },
    {
      icon: <IconTag size={13} />,
      label: "Hoạt động",
      value: `${acts} điểm dừng`,
    },
  ];

  return (
    <header className="animate-fade-up mb-4">
      {/* Chip thông số */}
      <div className="flex flex-wrap gap-2.5">
        {chips.map((c) => (
          <span
            key={c.label}
            className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-[13px] text-slate-600 shadow-2xs"
          >
            <span className="text-slate-400">{c.icon}</span>
            <span className="text-slate-400 font-medium">{c.label}:</span>
            <span className="font-bold text-slate-900">{c.value}</span>
          </span>
        ))}
      </div>

      {/* Diễn giải từ hệ thống AI */}
      <div className="mt-3.5 rounded-xl border border-brand-100 bg-brand-50/70 p-4 shadow-2xs">
        <p className="eyebrow text-brand-600">Gợi ý từ trợ lý du lịch AI</p>
        <p className="mt-1 text-sm leading-relaxed text-slate-700 font-medium">
          {result.explanation}
        </p>
      </div>

      {/* Trạng thái ràng buộc & yêu cầu (4-State Constraints) */}
      {result.constraintsSummary && result.constraintsSummary.length > 0 && (
        <div className="mt-3.5 rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <p className="eyebrow text-slate-500 mb-2.5">
            Kiểm tra ràng buộc chuyến đi (4-State Constraints Verification)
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
                    className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${badgeStyle}`}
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
  return (
    <section className="card overflow-hidden border-slate-200" aria-labelledby="engine-h">
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/70 px-5 py-3.5">
        <h3
          id="engine-h"
          className="flex items-center gap-2 text-sm font-semibold text-slate-900"
        >
          <span className="text-brand-600">
            <IconShield size={16} />
          </span>
          Thông số Multi-Agent Pipeline v10
        </h3>
        <span className="eyebrow text-slate-500">Đo lường thời gian thực</span>
      </div>

      <div className="grid grid-cols-2 gap-px bg-slate-100 sm:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="bg-white p-3.5">
            <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
              {s.label}
            </p>
            <p
              className={`mt-1 text-lg font-bold tabular-nums tracking-tight ${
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
              <p className="mt-0.5 text-[11px] text-slate-500">{s.hint}</p>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="mt-auto border-t border-slate-200 bg-white">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-8 sm:flex-row sm:px-6">
        <div className="text-center sm:text-left">
          <p className="text-sm font-bold text-slate-900">
            Travel AI Planner
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            Dự án Công nghệ Thông tin · Multi-Agent Pipeline &amp; Closed-World Database
          </p>
        </div>

        <nav className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs font-medium text-slate-500">
          <Link href="/" className="transition-colors hover:text-brand-600">
            Lập lịch trình
          </Link>
          <Link href="/discover" className="transition-colors hover:text-brand-600">
            Khám phá
          </Link>
          <Link href="/community" className="transition-colors hover:text-brand-600">
            Cộng đồng
          </Link>
          <Link href="/my-trips" className="transition-colors hover:text-brand-600">
            Chuyến đi của tôi
          </Link>
          <Link href="/login" className="transition-colors hover:text-brand-600">
            Tài khoản
          </Link>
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
    guestToken?: string;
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
            avgDuration?: number | null;
            openingHours?: any;
          } | null;
          scheduleIssue?: any;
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

function adaptPlan(res: ApiPlannerResponse, message: string): PlannerResult {
  const { intent, pool, itinerary } = res.data;
  const total = itinerary.totalCost ?? 0;

  const days = (itinerary.days ?? []).map((d) => ({
    dayIndex: d.dayIndex,
    theme: d.theme,
    pacingSummary: (d as any).pacingSummary,
    estimatedCostVnd: d.estimatedCost ?? 0,
    route: d.route,
    items: (d.activities ?? []).map((a, i) => ({
      id: `${d.dayIndex}-${i}`,
      placeId: a.place?.id ?? (a as any).placeId ?? null,
      time: a.time,
      title: a.place?.name ?? a.note ?? "Hoạt động",
      description: a.note || a.place?.address || undefined,
      rationale: (a as any).rationale,
      experienceTip: (a as any).experienceTip,
      type: (a.place?.category as ActivityType) ?? "ACTIVITY",
      costVnd: a.costVnd ?? 0,
      costIncludedInAccommodation: a.costIncludedInAccommodation,
      filledByFallback: a.filledBy === "backend_fallback",
      latitude: a.place?.latitude ?? null,
      longitude: a.place?.longitude ?? null,
      avgDuration: a.place?.avgDuration ?? (a as any).avgDuration ?? null,
      openingHours: a.place?.openingHours ?? (a as any).openingHours ?? null,
      scheduleIssue: a.scheduleIssue ?? (a as any).place?.scheduleIssue,
    })),
  }));

  const raw = itinerary.stats ?? {};
  const plannerTotal = raw.plannerTotal ?? 0;
  const plannerValid = raw.plannerValid ?? 0;
  const backendFilled = raw.backendFilled ?? 0;
  const hallucinated = raw.plannerHallucinated ?? 0;
  const semanticHard = raw.plannerSemanticHard ?? 0;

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

  const perPersonDaily =
    intent.budget === "low"
      ? 500000
      : intent.budget === "high"
        ? 3000000
        : 1500000;
  // Ưu tiên ngân sách thực tế người dùng đã chỉ định (VD: 5 triệu, 4 củ, 12tr)
  const targetBudget =
    intent.targetBudgetVnd && intent.targetBudgetVnd > 0
      ? intent.targetBudgetVnd
      : perPersonDaily * (intent.people || 1) * (intent.days || 1);
  const isBudgetIncomplete = itinerary.budgetStatus === "incomplete";
  const isOver = !isBudgetIncomplete && intent.budget !== "high" && total > targetBudget;

  const visibleEstimatedCost = isBudgetIncomplete
    ? (itinerary.activitiesCost ?? total)
    : total;

  return {
    title: itinerary.title,
    overviewStory: (itinerary as any).overviewStory,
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
      hint: "Agent #3 rà soát độc lập",
    },
    {
      label: "Chống ảo giác (Closed Guard)",
      value: s.hallucinations,
      hint: "Chặn địa điểm ngoài cơ sở dữ liệu",
      tone: s.hallucinations > 0 ? "warn" : "good",
    },
    {
      label: "Trùng lặp bị chặn",
      value: s.plannerDuplicate,
      hint: "Quy tắc chống lặp địa điểm",
    },
    {
      label: "Lọc sai ngữ nghĩa",
      value: s.plannerSemanticHard,
      hint: "Lọc quán ăn vặt/sai bữa",
      tone: s.plannerSemanticHard > 0 ? "warn" : "good",
    },
    {
      label: "Slot bỏ qua",
      value: s.skippedSlots,
      hint: "Slot tùy chọn linh hoạt",
      tone: s.skippedSlots > 0 ? "warn" : "good",
    },
  ];
}
