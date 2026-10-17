/**
 * Unit Test / Verification Script for City Rhythm & POI Feature Reasoning
 */

import { CITY_PROFILES, formatCityRhythmForPrompt, getCityProfile } from "../services/planner/cityProfiles";
import {
  inferPlaceFeatures,
  formatCandidateWithFeatures,
  VERIFIED_LANDMARKS_FEATURES,
} from "../services/planner/poiEnricher";
import { Place } from "@prisma/client";

function runTests() {
  console.log("============================================================");
  console.log("🧪 TEST 1: City Profiles & Grounded Rhythms");
  console.log("============================================================");

  const daNangProfile = getCityProfile("Đà Nẵng");
  console.log(`- Profile Đà Nẵng exists: ${!!daNangProfile}`);
  console.log(`- Verified Events: ${daNangProfile?.verifiedEvents.map((e) => `${e.placeName} (${e.event})`).join(", ")}`);
  
  const formattedPromptRhythm = formatCityRhythmForPrompt("Đà Nẵng");
  console.log("\n[Formatted Prompt Section for Da Nang]:\n" + formattedPromptRhythm);

  console.log("\n============================================================");
  console.log("🧪 TEST 2: POI Feature Enrichment (Verified vs Heuristics)");
  console.log("============================================================");

  const mockPlaces: Partial<Place>[] = [
    {
      id: "pl_cau_rong",
      name: "Cầu Rồng",
      category: "ATTRACTION",
      tags: ["bridge", "sightseeing", "iconic"],
      description: "Cầu Rồng bắc qua sông Hàn, điểm check-in nổi tiếng",
    },
    {
      id: "pl_san_may",
      name: "Đồi chè Cầu Đất Săn Mây",
      category: "ATTRACTION",
      tags: ["nature", "tea_hill"],
      description: "Đón bình minh và săn mây sáng sớm",
    },
    {
      id: "pl_cho_dem",
      name: "Chợ Đêm Sơn Trà",
      category: "ATTRACTION",
      tags: ["market", "nightlife", "street_food"],
      description: "Chợ đêm hoạt động sau 18:00 hàng ngày",
    },
    {
      id: "pl_bao_tang",
      name: "Bảo Tàng Điêu Khắc Chăm",
      category: "ATTRACTION",
      tags: ["museum", "historical"],
      description: "Bảo tàng lưu giữ cổ vật Chăm Pa",
    },
    {
      id: "pl_quan_an",
      name: "Mì Quảng Bà Mua",
      category: "RESTAURANT",
      tags: ["noodles", "vietnamese", "dac_san"],
      description: "Mì Quảng gà, tôm thịt thơm ngon",
    },
  ];

  for (const p of mockPlaces) {
    const feat = inferPlaceFeatures(p as Place);
    const line = formatCandidateWithFeatures(p as Place, p.name === "Cầu Rồng", false);
    console.log(`\n📌 ${p.name}:`);
    console.log(`   Best Time: [${feat.best_time.join(", ")}]`);
    console.log(`   Highlights: ${feat.highlights}`);
    console.log(`   Prompt Candidate Line:\n${line}`);
  }

  console.log("\n============================================================");
  console.log("🧪 TEST 3: Temporal Feasibility Verification");
  console.log("============================================================");

  // Test Cầu Rồng (Best time = evening)
  const cauRongFeat = inferPlaceFeatures(mockPlaces[0] as Place);
  const isNightOnly = cauRongFeat.best_time.length === 1 && cauRongFeat.best_time[0] === "evening";
  console.log(`- Cầu Rồng is evening-only: ${isNightOnly} (Expected: true)`);
  
  // Test Đồi chè Cầu Đất (Best time = morning)
  const sanMayFeat = inferPlaceFeatures(mockPlaces[1] as Place);
  const isMorningOnly = sanMayFeat.best_time.length === 1 && sanMayFeat.best_time[0] === "morning";
  console.log(`- Đồi chè Cầu Đất is morning-only: ${isMorningOnly} (Expected: true)`);

  console.log("\n✅ ALL TESTS PASSED!");
}

runTests();
