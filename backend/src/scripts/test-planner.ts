/**
 * Test script — Pipeline v10 (Multi-Agent Modular)
 * npx tsx src/scripts/test-planner.ts
 */

import dotenv from "dotenv";
dotenv.config();

import { generateTripPlan } from "../services/planner";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  console.log("╔═══════════════════════════════════════════════╗");
  console.log("║  TRAVEL AI — PIPELINE v10 TEST               ║");
  console.log("╚═══════════════════════════════════════════════╝\n");

  const scenarios = [
    {
      name: "Scenario 1: Ăn vặt chill 1 ngày",
      request: {
        message:
          "Mình muốn đi Đà Lạt 1 ngày, trọng tâm là ăn vặt, uống cafe chill và dạo chơi chụp hình.",
      },
    },
    {
      name: "Scenario 2: Nhóm bạn 2 ngày, lẩu nướng tối",
      request: {
        message:
          "4 đứa tụi mình muốn đi Đà Lạt 2 ngày, muốn đi tham quan nhiều nơi, ăn lẩu nướng tối, ngân sách sinh viên.",
        budget: "low" as const,
      },
    },
  ];

  for (const scenario of scenarios) {
    console.log(`\n${"=".repeat(64)}`);
    console.log(`🎬 ${scenario.name}`);
    console.log(`   "${scenario.request.message}"`);
    console.log("=".repeat(64));

    try {
      const result = await generateTripPlan(scenario.request);

      // Intent
      const mp = result.intent.mealPreferences;
      console.log(
        `\n📊 Intent: ${result.intent.city} ${result.intent.days}d ${result.intent.people}p budget:${result.intent.budget} vibe:${result.intent.vibe}`
      );
      console.log(`   Focus: [${result.intent.interests.join(", ")}]`);
      console.log(
        `   Meals: Sáng:[${mp.breakfast}] Trưa:[${mp.lunch}] Tối:[${mp.dinner}] Chung:[${mp.general}]`
      );
      console.log(
        `📦 Pool: H:${result.pool.hotels} M:${result.pool.mainDining} S:${result.pool.cafeAndSnacks} A:${result.pool.attractions}`
      );

      // Critic
      if (result.criticIssues.length > 0) {
        console.log(`\n🧐 CRITIC (${result.criticIssues.length} issues):`);
        for (const i of result.criticIssues) {
          const sev = (i.severity || "unknown").toUpperCase();
          const typ = i.type || "untyped";
          const day = i.dayIndex ?? "?";
          const slot = i.slot || "?";
          const reason = i.reason || "no reason given";
          console.log(`   [${sev}] Day ${day}/${slot} (${typ}): ${reason}`);
        }
      } else {
        console.log("\n🧐 CRITIC: Clean draft ✓");
      }

      // Final Itinerary
      console.log(`\n🗺️  ${result.itinerary.title}`);
      for (const day of result.itinerary.days) {
        console.log(
          `\n   📅 Ngày ${day.dayIndex}: ${day.theme} (~${day.estimatedCost.toLocaleString()}đ)`
        );
        for (const act of day.activities) {
          const badge = act.filledBy === "llm" ? "🤖" : "🔧";
          const price = act.place.avgPriceVnd
            ? `${(act.place.avgPriceVnd * result.intent.people).toLocaleString()}đ`
            : "Free";
          console.log(
            `      ${badge} ${act.time} [${act.slot}] ${act.place.name} (${price})`
          );
          if (act.note) console.log(`         → ${act.note}`);
        }

        // Route info
        const route = (day as any).route;
        if (route && route.totalDistanceKm > 0) {
          console.log(
            `      🚗 Di chuyển: ${route.totalDistanceKm} km | ~${route.estimatedTravelMinutes} phút`
          );
          for (const seg of route.segments) {
            if (seg.distanceKm > 0) {
              console.log(
                `         ${seg.from} → ${seg.to}: ${seg.distanceKm} km (~${seg.estimatedMinutes} phút)`
              );
            }
          }
        }
      }

      // Stats
      const s = result.itinerary.stats;
      console.log(
        `\n   📈 Planner: ${s.plannerValid}/${s.plannerTotal} valid (dup:${s.plannerDuplicate} halluc:${s.plannerHallucinated} semantic:${s.plannerSemanticHard})`
      );
      console.log(
        `      Pipeline: Backend:${s.backendFilled} | Critic:${s.criticCaught} | Skip:${s.skippedSlots}`
      );

      // Unmet
      if (result.itinerary.unmetRequirements.length > 0) {
        console.log("   ⚠️  Unmet:");
        for (const u of result.itinerary.unmetRequirements) {
          console.log(`      - ${u}`);
        }
      }

      // Errors
      if (result.itinerary.validationErrors.length > 0) {
        console.log("   🚫 Errors:");
        for (const e of result.itinerary.validationErrors) {
          console.log(`      - ${e}`);
        }
      }

      console.log(
        `\n   💰 Tổng: ${result.itinerary.totalCost.toLocaleString()}đ`
      );
    } catch (error: any) {
      console.error(`\n❌ ${error.message}`);
      if (error.stack) console.error(error.stack.split("\n").slice(0, 5).join("\n"));
    }

    console.log("\n" + "─".repeat(64));
  }
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
