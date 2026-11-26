"use client";

import { useEffect, useRef, useState } from "react";
import type { EditIntent } from "../lib/types";
import { IconSend, IconSparkles, IconBot, IconUser, IconAlert } from "./Icons";
import { apiFetch } from "../lib/auth";

interface ChatMessage {
  role: "user" | "ai";
  text: string;
  requiresConfirmation?: boolean;
  summary?: string;
  isStreaming?: boolean;
}

interface TripPayload {
  id: string;
  title: string;
  city: string;
  days: number;
  people: number;
  totalBudgetVnd: number | null;
  budgetCapVnd?: number | null;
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

const QUICK_ACTIONS: Array<{ label: string; intent: EditIntent; prompt: string }> =
  [
    { label: "Đổi quán trưa ngày 1", intent: "REPLACE", prompt: "Đổi quán ăn trưa ngày 1 sang quán khác" },
    { label: "Thêm quán cafe", intent: "ADD", prompt: "Thêm một quán cafe check-in vào ngày 2" },
    { label: "Bớt hoạt động đắt nhất", intent: "REMOVE", prompt: "Bớt một hoạt động có chi phí cao nhất" },
    { label: "Tối ưu lại lộ trình", intent: "REOPTIMIZE_ROUTE", prompt: "Sắp xếp lại lộ trình để giảm thời gian di chuyển" },
    { label: "Cân đối ngân sách", intent: "ADJUST_BUDGET", prompt: "Điều chỉnh để không vượt quá ngân sách" },
  ];

export interface HighlightTarget {
  id?: string;
  placeId?: string;
  title?: string;
  dayIndex?: number;
}

function cleanResponseText(raw: any): string {
  if (typeof raw !== "string") return "";
  let text = raw.trim();
  text = text.replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/i, "$1").trim();
  if (text.startsWith("{") && text.endsWith("}")) {
    try {
      const parsed = JSON.parse(text);
      if (typeof parsed.response === "string" && parsed.response.trim()) return parsed.response.trim();
      if (typeof parsed.message === "string" && parsed.message.trim()) return parsed.message.trim();
      if (typeof parsed.text === "string" && parsed.text.trim()) return parsed.text.trim();
      if (typeof parsed.reply === "string" && parsed.reply.trim()) return parsed.reply.trim();
    } catch {}
  }
  return text;
}

export default function AIChatSidebar({
  itineraryId = null,
  onTripUpdated,
  onHighlightActivity,
  resetTrigger,
}: {
  itineraryId?: string | null;
  onTripUpdated?: (trip: TripPayload) => void;
  onHighlightActivity?: (target: HighlightTarget | null) => void;
  resetTrigger?: number;
}) {
  const [input, setInput] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [pendingAction, setPendingAction] = useState<any>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: "ai",
      text: "Lịch trình đã sẵn sàng! Bạn muốn tinh chỉnh phần nào? Có thể yêu cầu đổi quán ăn, thêm điểm check-in, tối ưu cung đường di chuyển hoặc cân đối ngân sách.",
    },
  ]);

  // Khi người dùng bấm Khôi phục lịch trình gốc, xóa sạch pendingAction đang treo dở
  useEffect(() => {
    if (resetTrigger && resetTrigger > 0) {
      setPendingAction(null);
      setMessages((prev) => [
        ...prev,
        {
          role: "ai",
          text: "🔄 Đã khôi phục về lịch trình gốc ban đầu! Bạn có thể tiếp tục xem hoặc yêu cầu điều chỉnh mới nhé.",
        },
      ]);
    }
  }, [resetTrigger]);

  const messagesContainerRef = useRef<HTMLDivElement>(null);

  // Cuộn NỘI BỘ trong khung chat, tuyệt đối không cuộn toàn bộ trang web (tránh lỗi nhảy page)
  useEffect(() => {
    if (messagesContainerRef.current) {
      messagesContainerRef.current.scrollTo({
        top: messagesContainerRef.current.scrollHeight,
        behavior: "smooth",
      });
    }
  }, [messages, isTyping]);

  const streamAIMessage = (
    fullText: string,
    meta: { requiresConfirmation?: boolean; summary?: string } = {},
    onDone?: () => void
  ) => {
    setMessages((prev) => [
      ...prev,
      {
        role: "ai",
        text: "",
        isStreaming: true,
        requiresConfirmation: meta.requiresConfirmation,
        summary: meta.summary,
      },
    ]);

    let curr = 0;
    const step = 3;
    const interval = setInterval(() => {
      curr += step;
      if (curr >= fullText.length) {
        clearInterval(interval);
        setMessages((prev) => {
          const next = [...prev];
          const last = next[next.length - 1];
          if (last && last.role === "ai") {
            next[next.length - 1] = {
              ...last,
              text: fullText,
              isStreaming: false,
            };
          }
          return next;
        });
        if (onDone) onDone();
      } else {
        const partial = fullText.slice(0, curr);
        setMessages((prev) => {
          const next = [...prev];
          const last = next[next.length - 1];
          if (last && last.role === "ai") {
            next[next.length - 1] = {
              ...last,
              text: partial,
              isStreaming: true,
            };
          }
          return next;
        });
      }
    }, 16);
  };

  const handleConfirmAction = (confirmed: boolean) => {
    if (!pendingAction || isTyping) return;
    setIsTyping(true);

    const prevPending = pendingAction;

    apiFetch<{
      data: {
        response: string;
        applied?: boolean;
        requiresConfirmation?: boolean;
        pendingAction?: any;
        itinerary?: TripPayload;
      };
    }>("/planner/chat", {
      method: "POST",
      json: {
        message: confirmed ? "Xác nhận đồng ý thay đổi" : "Hủy thao tác",
        confirmed,
        pendingAction,
        itineraryId: itineraryId ?? undefined,
      },
    })
      .then((res) => {
        streamAIMessage(cleanResponseText(res.data.response), {}, () => {
          setPendingAction(null);
          if (res.data.itinerary && onTripUpdated) {
            onTripUpdated(res.data.itinerary);
          }
          if (confirmed && prevPending && onHighlightActivity) {
            onHighlightActivity({
              id: prevPending.targetItemId,
              placeId: prevPending.replacementPlaceId || prevPending.targetPlaceId,
              title: prevPending.replacement || prevPending.target,
              dayIndex: prevPending.dayIndex,
            });
          }
        });
      })
      .catch((error) => {
        setMessages((prev) => [
          ...prev,
          {
            role: "ai",
            text: `Lỗi: ${error instanceof Error ? error.message : "không xác định"}.`,
          },
        ]);
      })
      .finally(() => setIsTyping(false));
  };

  const send = (raw: string) => {
    const text = raw.trim();
    if (!text || isTyping) return;

    setMessages((prev) => [...prev, { role: "user", text }]);
    setInput("");
    setIsTyping(true);

    const history = messages.map((message) => ({
      role: message.role === "ai" ? "assistant" : "user",
      content: message.text,
    }));

    apiFetch<{
      data: {
        response: string;
        applied?: boolean;
        requiresConfirmation?: boolean;
        pendingAction?: any;
        summary?: string;
        itinerary?: TripPayload;
      };
    }>("/planner/chat", {
      method: "POST",
      json: {
        message: text,
        history,
        itineraryId: itineraryId ?? undefined,
        pendingAction: pendingAction || undefined,
      },
    })
      .then((res) => {
        const isConfirm = Boolean(res.data.requiresConfirmation && res.data.pendingAction);
        streamAIMessage(
          cleanResponseText(res.data.response),
          { requiresConfirmation: isConfirm, summary: res.data.summary },
          () => {
            if (isConfirm) {
              setPendingAction(res.data.pendingAction);
              if (onHighlightActivity && res.data.pendingAction) {
                onHighlightActivity({
                  id: res.data.pendingAction.targetItemId,
                  placeId: res.data.pendingAction.targetPlaceId || res.data.pendingAction.replacementPlaceId,
                  title: res.data.pendingAction.target || res.data.pendingAction.replacementTitle,
                  dayIndex: res.data.pendingAction.dayIndex,
                });
              }
            } else {
              setPendingAction(null);
            }

            if (res.data.itinerary && onTripUpdated) {
              onTripUpdated(res.data.itinerary);
            }
          }
        );
      })
      .catch((error) => {
        setMessages((prev) => [
          ...prev,
          {
            role: "ai",
            text: `Không thể kết nối trợ lý: ${error instanceof Error ? error.message : "lỗi không xác định"}.`,
          },
        ]);
      })
      .finally(() => setIsTyping(false));
  };

  return (
    <div className="card flex h-[580px] flex-col overflow-hidden border-slate-200/90 shadow-sm">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/80 px-4 py-3.5">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-tr from-brand-700 to-indigo-500 text-white shadow-xs">
            <IconBot size={17} />
          </span>
          <div className="leading-tight">
            <h3 className="text-[13.5px] font-bold text-slate-900">
              Trợ lý AI Tinh chỉnh
            </h3>
            <p className="text-[11px] text-slate-500">
              Đồng bộ hai chiều với Lịch trình
            </p>
          </div>
        </div>
        <span className="flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
          Trực tuyến
        </span>
      </div>

      {/* Khung tin nhắn - cuộn mượt mà nội bộ, không cuộn window */}
      <div
        ref={messagesContainerRef}
        className="scrollbar-slim flex-1 space-y-3.5 overflow-y-auto bg-slate-50/40 p-3.5"
        role="log"
        aria-live="polite"
        aria-label="Cuộc trò chuyện với trợ lý du lịch"
      >
        {messages.map((msg, i) => (
          <div
            key={i}
            className={`flex gap-2 ${msg.role === "user" ? "justify-end" : "justify-start"}`}
          >
            {msg.role === "ai" && (
              <span className="mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-100 text-brand-700 shadow-2xs">
                <IconSparkles size={12} />
              </span>
            )}

            <div
              className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed shadow-2xs ${
                msg.role === "user"
                  ? "rounded-br-xs bg-brand-600 text-white font-normal"
                  : "rounded-bl-xs border border-slate-200/80 bg-white text-slate-800"
              }`}
            >
              <div className="whitespace-pre-line">
                {msg.text}
                {msg.isStreaming && (
                  <span className="inline-block w-1.5 h-3.5 bg-brand-600 ml-1 animate-pulse align-middle" />
                )}
              </div>

              {/* Action Box xác nhận nếu tin nhắn này yêu cầu confirm */}
              {msg.role === "ai" &&
                msg.requiresConfirmation &&
                i === messages.length - 1 &&
                pendingAction && (
                  <div className="mt-2.5 rounded-xl border border-amber-200/90 bg-amber-50/90 p-2.5 text-amber-950 shadow-2xs">
                    <div className="flex items-center gap-1.5 text-[11.5px] font-bold text-amber-900">
                      <span className="flex h-4 w-4 items-center justify-center rounded-full bg-amber-200 text-[11px] font-bold text-amber-900">
                        !
                      </span>
                      <span>Xác nhận thay đổi lịch trình</span>
                    </div>
                    {msg.summary && (
                      <p className="mt-1 text-[11.5px] font-semibold text-amber-800">
                        {msg.summary}
                      </p>
                    )}
                    <div className="mt-2 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleConfirmAction(true)}
                        disabled={isTyping}
                        className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-semibold text-white shadow-xs transition-colors hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                      >
                        <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                        Đồng ý thay đổi
                      </button>
                      <button
                        type="button"
                        onClick={() => handleConfirmAction(false)}
                        disabled={isTyping}
                        className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 shadow-2xs transition-colors hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
                      >
                        Hủy
                      </button>
                    </div>
                  </div>
                )}
            </div>

            {msg.role === "user" && (
              <span className="mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-200 text-slate-600">
                <IconUser size={12} />
              </span>
            )}
          </div>
        ))}

        {isTyping && (
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-100 text-brand-700 shadow-2xs">
              <IconSparkles size={12} />
            </span>
            <span className="flex items-center gap-1 rounded-2xl rounded-bl-xs border border-slate-200 bg-white px-3.5 py-2.5 shadow-2xs">
              {[0, 1, 2].map((i) => (
                <span
                  key={i}
                  className="h-1.5 w-1.5 animate-pulse-soft rounded-full bg-brand-500"
                  style={{ animationDelay: `${i * 0.18}s` }}
                />
              ))}
            </span>
          </div>
        )}
      </div>

      {/* Gợi ý nhanh */}
      <div className="border-t border-slate-100 bg-white px-3 pt-2.5 pb-2">
        <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
          Gợi ý chỉnh sửa nhanh
        </p>
        <div className="flex flex-wrap gap-1.5 max-h-20 overflow-y-auto scrollbar-slim">
          {QUICK_ACTIONS.map((a) => (
            <button
              key={a.intent + a.label}
              type="button"
              onClick={() => send(a.prompt)}
              disabled={isTyping}
              className="rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-1 text-[11px] font-medium text-slate-600 transition-colors hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700 disabled:opacity-50"
            >
              {a.label}
            </button>
          ))}
        </div>
      </div>

      {/* Ô nhập tin nhắn */}
      <div className="border-t border-slate-200 bg-white p-3">
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send(input);
              }
            }}
            placeholder="Yêu cầu thay đổi (vd: đổi quán trưa ngày 1)..."
            aria-label="Nhập yêu cầu chỉnh sửa"
            className="field !rounded-full !py-2.5 !pl-4 !pr-3 text-[13px]"
          />
          <button
            type="button"
            onClick={() => send(input)}
            disabled={!input.trim() || isTyping}
            aria-label="Gửi yêu cầu"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-600 text-white transition-all hover:bg-brand-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400 shadow-2xs"
          >
            <IconSend size={16} />
          </button>
        </div>
        <p className="mt-2 flex items-center gap-1.5 px-1 text-[11px] text-slate-500">
          <IconAlert size={11} />
          {itineraryId
            ? "Mọi thay đổi từ AI sẽ cập nhật ngay vào lịch trình và CSDL."
            : "Lịch trình hiện tại sẽ được cập nhật trực tiếp theo yêu cầu của bạn."}
        </p>
      </div>
    </div>
  );
}
