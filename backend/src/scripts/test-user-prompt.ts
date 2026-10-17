import dotenv from "dotenv";
dotenv.config();

import { generateTripPlan } from "../services/planner";
import { prisma } from "../db/prismaClient";

async function run() {
  const message =
    "Len cho t 1 cai lich trinh di du lich da nang tam 2-3 ngay chi phi tu thoai mai khach san thi thue gan trung tam ty voi ca di du lich thi di chill chill roi toi an nuong t khong an chay nhe";

  console.log("=== Testing User Prompt ===");
  console.log("Prompt:", message);

  try {
    const result = await generateTripPlan({ message });
    console.log("\n--- Intent Extracted ---");
    console.log("City:", result.intent.city);
    console.log("Days:", result.intent.days);
    console.log("People:", result.intent.people);
    console.log("Budget:", result.intent.budget);
    console.log("Must Visit:", result.intent.mustVisitPlaces);
    console.log("Evening preference:", result.intent.activityPreferences.evening);
    console.log("Hotel near anchor:", result.intent.spatialConstraints.hotelNear);

    console.log("\n--- Accommodation ---");
    if (result.itinerary.accommodation) {
      const acc = result.itinerary.accommodation;
      console.log(`Status: ${acc.status}`);
      if (acc.conflictReason) console.log(`Conflict Reason: ${acc.conflictReason}`);
      console.log(`Hotel: ${acc.hotel?.name || "None"}`);
      console.log(`Distance to anchor (${acc.anchorName}): ${acc.distanceToAnchorKm} km`);
      console.log(`Nights: ${acc.nights}, Cost: ${acc.estimatedCostVnd?.toLocaleString() ?? "Chưa xác định"} VND`);
    } else {
      console.log("No accommodation assigned");
    }

    console.log(`\nBudget Status: ${result.itinerary.budgetStatus}`);
    console.log("Constraints Summary:");
    for (const c of result.itinerary.constraintsSummary) {
      console.log(`  [${c.status.toUpperCase()}] (${c.category}) ${c.name}: ${c.detail}`);
    }

    console.log("\n--- Days & Evening Activities ---");
    for (const d of result.itinerary.days) {
      console.log(`Day ${d.dayIndex}: ${d.theme} (${d.route?.totalDistanceKm || 0}km, ~${d.route?.estimatedTravelMinutes || 0}min)`);
      for (const a of d.activities) {
        console.log(`  [${a.time}] [${a.slot}] ${a.place.name} (${a.place.category}, ${a.place.avgPriceVnd?.toLocaleString() || 0}đ) - by:${a.filledBy}`);
      }
    }

    console.log("\n--- Budget Integrity ---");
    console.log(`Activities Cost: ${result.itinerary.activitiesCost.toLocaleString()} VND`);
    console.log(`Hotel Cost:      ${result.itinerary.hotelCost.toLocaleString()} VND`);
    console.log(`Total Cost:      ${result.itinerary.totalCost.toLocaleString()} VND`);
    console.log(`Integrity Check: ${result.itinerary.activitiesCost + result.itinerary.hotelCost === result.itinerary.totalCost ? "PASSED" : "FAILED"}`);

    console.log("\n--- Pipeline Stats ---");
    console.log(JSON.stringify(result.itinerary.stats, null, 2));

  } catch (err: any) {
    console.error("Error during run:", err);
  } finally {
    await prisma.$disconnect();
  }
}

run();
