"use client";

import { useEffect, useRef, useState } from "react";
import type { EditIntent } from "../lib/types";
import { IconSend, IconSparkles, IconBot, IconUsers, IconAlert } from "./Icons";
import { apiFetch } from "../lib/auth";

interface ChatMessage {
  role: "user" | "ai";
  text: string;
}

/** Minimal shape trip từ response chat (đủ để hydrate lại timeline). */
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

/** Quick-reply bám đúng enum EditIntent trong prisma/schema.prisma. */
const QUICK_ACTIONS: Array<{ label: string; intent: EditIntent; prompt: string }> =
  [
    { label: "Đổi quán trưa ngày 1", intent: "REPLACE", prompt: "Đổi quán ăn trưa ngày 1 sang quán khác" },
    { label: "Thêm quán cafe", intent: "ADD", prompt: "Thêm một quán cafe check-in vào ngày 2" },
    { label: "Bớt hoạt động", intent: "REMOVE", prompt: "Bớt một hoạt động có chi phí cao nhất" },
    { label: "Sắp xếp lại lộ trình", intent: "REOPTIMIZE_ROUTE", prompt: "Sắp xếp lại lộ trình để giảm thời gian di chuyển" },
    { label: "Giữ ngân sách 5 triệu", intent: "ADJUST_BUDGET", prompt: "Điều chỉnh để không vượt ngân sách 5 triệu" },
  ];

/**
 * Khung chat chỉnh sửa lịch trình bằng ngôn ngữ tự nhiên.
 *
 * Gọi POST `/api/planner/chat` kèm `itineraryId` (nếu có) — backend phân loại
 * EditIntent (ADD/REMOVE/REPLACE/REOPTIMIZE_ROUTE/ADJUST_BUDGET) và thực thi
 * trên DB. Khi lịch trình thay đổi, `onTripUpdated(trip)` được gọi để page
 * đồng bộ lại timeline NGAY (hai chiều UI ↔ AI).
 */
export default function AIChatSidebar({
  itineraryId = null,
  onTripUpdated,
}: {
  itineraryId?: string | null;
  onTripUpdated?: (trip: TripPayload) => void;
}) {
  const [input, setInput] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: "ai",
      text: "Lịch trình đã sẵn sàng. Bạn muốn chỉnh phần nào? Có thể đổi quán ăn, thêm điểm tham quan, sắp xếp lại lộ trình hoặc điều chỉnh ngân sách.",
    },
  ]);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isTyping]);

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
      data: { response: string; applied?: boolean; itinerary?: TripPayload };
    }>("/planner/chat", {
      method: "POST",
      json: { message: text, history, itineraryId: itineraryId ?? undefined },
    })
      .then((res) => {
        setMessages((prev) => [...prev, { role: "ai", text: res.data.response }]);
        if (res.data.itinerary && onTripUpdated) {
          onTripUpdated(res.data.itinerary);
        }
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
    <div className="card flex h-[560px] flex-col overflow-hidden lg:sticky lg:top-24">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/70 px-4 py-3.5">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-white">
            <IconBot size={17} />
          </span>
          <div className="leading-tight">
            <h3 className="text-[14px] font-semibold text-slate-900">
              Trợ lý chỉnh sửa
            </h3>
            <p className="text-[11px] text-slate-500">
              Tra cứu dữ liệu địa điểm · phản hồi tức thì
            </p>
          </div>
        </div>
        <span className="flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
          Sẵn sàng
        </span>
      </div>

      {/* Khung tin nhắn */}
      <div
        className="scrollbar-slim flex-1 space-y-3 overflow-y-auto bg-slate-50/50 p-4"
        role="log"
        aria-live="polite"
        aria-label="Cuộc trò chuyện với trợ lý"
      >
        {messages.map((msg, i) => (
          <div
            key={i}
            className={`flex gap-2 ${msg.role === "user" ? "justify-end" : "justify-start"}`}
          >
            {msg.role === "ai" && (
              <span className="mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-100 text-brand-700">
                <IconSparkles size={13} />
              </span>
            )}

            <div
              className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed ${
                msg.role === "user"
                  ? "rounded-br-sm bg-brand-600 text-white"
                  : "rounded-bl-sm border border-slate-200 bg-white text-slate-700"
              }`}
            >
              {msg.text}
            </div>

            {msg.role === "user" && (
              <span className="mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-200 text-slate-600">
                <IconUsers size={13} />
              </span>
            )}
          </div>
        ))}

        {isTyping && (
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-100 text-brand-700">
              <IconSparkles size={13} />
            </span>
            <span className="flex items-center gap-1 rounded-2xl rounded-bl-sm border border-slate-200 bg-white px-3.5 py-3">
              {[0, 1, 2].map((i) => (
                <span
                  key={i}
                  className="h-1.5 w-1.5 animate-pulse-soft rounded-full bg-slate-400"
                  style={{ animationDelay: `${i * 0.18}s` }}
                />
              ))}
            </span>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Quick actions */}
      <div className="border-t border-slate-100 bg-white px-3 pt-3">
        <p className="mb-2 px-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
          Gợi ý nhanh
        </p>
        <div className="flex flex-wrap gap-1.5 pb-3">
          {QUICK_ACTIONS.map((a) => (
            <button
              key={a.intent + a.label}
              onClick={() => send(a.prompt)}
              disabled={isTyping}
              className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11.5px] font-medium text-slate-600 transition-colors hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700 disabled:opacity-50"
            >
              {a.label}
            </button>
          ))}
        </div>
      </div>

      {/* Nhập liệu */}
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
            placeholder="Nhập yêu cầu chỉnh sửa..."
            aria-label="Nhập yêu cầu chỉnh sửa"
            className="field !rounded-full !py-2.5 !pl-4 !pr-3 text-[13px]"
          />
          <button
            onClick={() => send(input)}
            disabled={!input.trim() || isTyping}
            aria-label="Gửi yêu cầu"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-600 text-white transition-colors hover:bg-brand-700 disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            <IconSend size={17} />
          </button>
        </div>          <p className="mt-2 flex items-center gap-1.5 px-1 text-[10.5px] text-slate-400">
            <IconAlert size={11} />
            {itineraryId
              ? "Trợ lý áp dụng thay đổi trực tiếp lên lịch trình đang mở."
              : "Tạo lịch trình trước để trợ lý có thể chỉnh sửa hộ bạn."}
          </p>
      </div>
    </div>
  );
}
