"use client";

import { useState } from "react";
import { createItinerary, type CreateItineraryResponse } from "@/lib/api";

export default function HomePage() {
  const [message, setMessage] = useState(
    "Lên lịch trình 3 ngày 2 đêm ở Đà Nẵng cho 2 người, ngân sách 5 triệu"
  );
  const [result, setResult] = useState<CreateItineraryResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit() {
    setLoading(true);
    setError(null);
    try {
      const data = await createItinerary(message);
      setResult(data);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main style={{ maxWidth: 720, margin: "40px auto", fontFamily: "sans-serif" }}>
      <h1>Travel AI Planner</h1>
      <textarea
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        rows={3}
        style={{ width: "100%" }}
      />
      <button onClick={handleSubmit} disabled={loading} style={{ marginTop: 12 }}>
        {loading ? "Đang lập kế hoạch..." : "Tạo lịch trình"}
      </button>

      {error && <p style={{ color: "red" }}>{error}</p>}

      {result && (
        <div style={{ marginTop: 24 }}>
          <p>{result.explanation}</p>
          <pre style={{ background: "#f5f5f5", padding: 12, overflowX: "auto" }}>
            {JSON.stringify(result.budgetSummary, null, 2)}
          </pre>
        </div>
      )}
    </main>
  );
}
