"use client";

import { useState } from "react";
import { planItinerary, type PlanResponse } from "@/lib/api";

const SESSION_ID = "demo-session-1"; // TODO: sinh động theo user đăng nhập

export default function HomePage() {
  const [message, setMessage] = useState("");
  const [result, setResult] = useState<PlanResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!message.trim()) return;

    setLoading(true);
    setError(null);
    try {
      const response = await planItinerary(SESSION_ID, message);
      setResult(response);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Có lỗi xảy ra");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main style={{ maxWidth: 640, margin: "40px auto", padding: 16, fontFamily: "sans-serif" }}>
      <h1>Travel AI Planner</h1>
      <p>Nhập yêu cầu du lịch của bạn bằng ngôn ngữ tự nhiên.</p>

      <form onSubmit={handleSubmit} style={{ display: "flex", gap: 8, marginTop: 16 }}>
        <input
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Ví dụ: Tôi muốn đi Đà Lạt 3 ngày 2 đêm, ngân sách 5 triệu..."
          style={{ flex: 1, padding: 8 }}
        />
        <button type="submit" disabled={loading}>
          {loading ? "Đang xử lý..." : "Gửi"}
        </button>
      </form>

      {error && <p style={{ color: "red" }}>{error}</p>}

      {result?.type === "clarification" && (
        <p style={{ marginTop: 24 }}>
          <strong>AI hỏi lại:</strong> {result.question}
        </p>
      )}

      {result?.type === "itinerary" && (
        <div style={{ marginTop: 24 }}>
          <h2>Lịch trình gợi ý</h2>
          <p>{result.explanation}</p>
          <pre style={{ background: "#f5f5f5", padding: 12, overflowX: "auto" }}>
            {JSON.stringify(result.itinerary, null, 2)}
          </pre>
        </div>
      )}
    </main>
  );
}
