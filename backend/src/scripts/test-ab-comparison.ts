/**
 * A/B Comparison Benchmark — 2 LLM (Planner Self-Review) vs 3 LLM (Planner + Critic)
 *
 * Chạy lệnh:
 * npx tsx src/scripts/test-ab-comparison.ts
 */

import dotenv from "dotenv";
dotenv.config();

import { generateTripPlan, PlannerResult } from "../services/planner";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

interface RunSummary {
  mode: "2-llm" | "3-llm";
  totalTimeMs: number;
  intentTimeMs: number;
  plannerTimeMs: number;
  criticTimeMs: number;
  plannerValid: number;
  plannerTotal: number;
  plannerDuplicate: number;
  plannerHallucinated: number;
  criticCaught: number;
  backendFilled: number;
  skippedSlots: number;
  lunchPlaces: string[];
  dinnerPlaces: string[];
  totalCostVnd: number;
  criticIssueReasons: string[];
  unmetCount: number;
}

async function runScenario(
  name: string,
  request: { message: string; budget?: "low" | "medium" | "high" }
) {
  console.log(`\n================================================================`);
  console.log(`🧪 A/B TEST: ${name}`);
  console.log(`   Message: "${request.message}"`);
  console.log(`================================================================`);

  const modes: Array<"2-llm" | "3-llm"> = ["2-llm", "3-llm"];
  const summaries: RunSummary[] = [];

  for (const mode of modes) {
    const is3LLM = mode === "3-llm";
    console.log(`\n------------------------------------------------`);
    console.log(`▶️ ĐANG CHẠY CẤU HÌNH: ${mode.toUpperCase()} (Critic: ${is3LLM ? "ON" : "OFF"})...`);
    console.log(`------------------------------------------------`);

    try {
      const res: PlannerResult = await generateTripPlan({
        message: request.message,
        budget: request.budget,
        enableCritic: is3LLM,
      });

      const lunch = res.itinerary.days.flatMap((d) =>
        d.activities.filter((a) => a.slot === "lunch").map((a) => `${a.place.name} (${a.filledBy === "llm" ? "AI" : "Backend"})`)
      );
      const dinner = res.itinerary.days.flatMap((d) =>
        d.activities.filter((a) => a.slot === "dinner").map((a) => `${a.place.name} (${a.filledBy === "llm" ? "AI" : "Backend"})`)
      );

      const s = res.itinerary.stats;
      const meta = res.metadata?.durationMs;

      summaries.push({
        mode,
        totalTimeMs: meta?.total ?? 0,
        intentTimeMs: meta?.intent ?? 0,
        plannerTimeMs: meta?.planner ?? 0,
        criticTimeMs: meta?.critic ?? 0,
        plannerValid: s.plannerValid,
        plannerTotal: s.plannerTotal,
        plannerDuplicate: s.plannerDuplicate,
        plannerHallucinated: s.plannerHallucinated,
        criticCaught: s.criticCaught,
        backendFilled: s.backendFilled,
        skippedSlots: s.skippedSlots,
        lunchPlaces: lunch,
        dinnerPlaces: dinner,
        totalCostVnd: res.itinerary.totalCost,
        criticIssueReasons: res.criticIssues.map((i) => `[${i.type}] ${i.reason}`),
        unmetCount: res.itinerary.unmetRequirements.length,
      });
    } catch (err: any) {
      console.error(`❌ Lỗi khi chạy mode ${mode}:`, err.message);
    }
  }

  // Bảng so sánh
  console.log(`\n================================================================`);
  console.log(`📊 BẢNG SO SÁNH ĐỐI ĐẦU: ${name}`);
  console.log(`================================================================`);

  if (summaries.length === 2) {
    const [a, b] = summaries; // a = 2-llm, b = 3-llm
    console.log(`\n| Tiêu chí | Cấu hình A (2-LLM) | Cấu hình B (3-LLM) | Nhận xét |`);
    console.log(`|---|:---:|:---:|---|`);
    console.log(`| ⏱️ Tổng thời gian | **${a.totalTimeMs}ms** | **${b.totalTimeMs}ms** | ${a.totalTimeMs < b.totalTimeMs ? `2-LLM nhanh hơn ${Math.round((b.totalTimeMs - a.totalTimeMs)/1000)}s` : "Tương đương"} |`);
    console.log(`| 🧠 Thời gian LLM Critic | ${a.criticTimeMs}ms (Bỏ qua) | ${b.criticTimeMs}ms | Tiết kiệm ${b.criticTimeMs}ms |`);
    console.log(`| ✍️ Planner Tự chọn đúng | ${a.plannerValid}/${a.plannerTotal} | ${b.plannerValid}/${b.plannerTotal} | |`);
    console.log(`| 🧐 Critic bắt lỗi | ${a.criticCaught} | ${b.criticCaught} | ${b.criticCaught > 0 ? b.criticIssueReasons.join("; ") : "Không phát hiện lỗi"} |`);
    console.log(`| 🔧 Backend Repair cứu | ${a.backendFilled} | ${b.backendFilled} | |`);
    console.log(`| ❌ Bị trùng (Duplicate) | ${a.plannerDuplicate} | ${b.plannerDuplicate} | |`);
    console.log(`| 👻 ID ảo (Hallucination)| ${a.plannerHallucinated} | ${b.plannerHallucinated} | |`);
    console.log(`| 🍽️ Địa điểm Bữa trưa | ${a.lunchPlaces.join(", ") || "Trống"} | ${b.lunchPlaces.join(", ") || "Trống"} | |`);
    console.log(`| 🍖 Địa điểm Bữa tối | ${a.dinnerPlaces.join(", ") || "Trống"} | ${b.dinnerPlaces.join(", ") || "Trống"} | |`);
    console.log(`| 💰 Tổng chi phí | ${a.totalCostVnd.toLocaleString()}đ | ${b.totalCostVnd.toLocaleString()}đ | |`);
  }
}

async function main() {
  console.log("╔═══════════════════════════════════════════════════════════════╗");
  console.log("║     TRAVEL AI — SO SÁNH ĐỐI ĐẦU: 2 LLM vs 3 LLM (ABLATION)    ║");
  console.log("╚═══════════════════════════════════════════════════════════════╝");

  // Test Kịch bản 1: Ăn vặt chill 1 ngày (user không yêu cầu lẩu nướng)
  await runScenario("Kịch bản 1: Ăn vặt chill 1 ngày", {
    message: "Mình muốn đi Đà Lạt 1 ngày, trọng tâm là ăn vặt, uống cafe chill và dạo chơi chụp hình.",
  });

  // Test Kịch bản 2: Lẩu nướng tối 2 ngày (có yêu cầu khắt khe slot dinner)
  await runScenario("Kịch bản 2: Nhóm bạn 2 ngày, lẩu nướng tối", {
    message: "4 đứa tụi mình muốn đi Đà Lạt 2 ngày, muốn đi tham quan nhiều nơi, ăn lẩu nướng tối, ngân sách sinh viên.",
    budget: "low",
  });
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
