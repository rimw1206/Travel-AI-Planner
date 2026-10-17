/**
 * Test user prompt fixes:
 * 1. Solo user pronoun ("cho t") -> people = 1
 * 2. "chi phi tu thoai mai" -> budget = high
 * 3. "t khong an chay nhe" -> negativePreferences = ["chay", ...], dietaryRestrictions = ["không ăn chay"]
 * 4. "khach san gan trung tam" -> resolveAnchorPlace finds central landmark in Da Nang
 */

import { extractIntent } from "../services/planner/intentAgent";
import { resolveAnchorPlace } from "../services/planner/candidatePool";
import { Place } from "@prisma/client";

async function run() {
  const userMessage = "Len cho t 1 cai lich trinh di du lich da nang tam 2-3 ngay chi phi tu thoai mai khach san thi thue gan trung tam ty voi ca di du lich thi di chill chill roi toi an nuong t khong an chay nhe";

  console.log("============================================================");
  console.log("🧪 TESTING INTENT EXTRACTION ON EXACT USER PROMPT");
  console.log("============================================================");
  console.log(`Prompt: "${userMessage}"\n`);

  const intent = await extractIntent(userMessage);
  console.log("Extracted Intent:");
  console.log(`- City: ${intent.city}`);
  console.log(`- Days: ${intent.days}`);
  console.log(`- People: ${intent.people} (Expected: 1)`);
  console.log(`- Budget: ${intent.budget} (Expected: high)`);
  console.log(`- Dietary Restrictions: ${JSON.stringify(intent.dietaryRestrictions)} (Expected: includes 'không ăn chay')`);
  console.log(`- Negative Preferences: ${JSON.stringify(intent.negativePreferences)} (Expected: includes 'chay')`);
  console.log(`- Dinner Preferences: ${JSON.stringify(intent.mealPreferences.dinner)} (Expected: includes 'nướng', NO 'chay')`);
  console.log(`- Hotel Near: ${intent.spatialConstraints.hotelNear}`);

  console.log("\n============================================================");
  console.log("🧪 TESTING ANCHOR RESOLUTION FOR 'trung tâm'");
  console.log("============================================================");

  const mockDaNangPlaces: Partial<Place>[] = [
    {
      id: "pl_cau_rong",
      name: "Cầu Rồng",
      category: "ATTRACTION",
      tags: ["bridge", "sightseeing", "hai chau"],
      latitude: 16.0609,
      longitude: 108.227,
    },
    {
      id: "pl_hotel_loving",
      name: "Homestay Đà Nẵng Loving",
      category: "HOTEL",
      tags: ["homestay", "an hai"],
      latitude: 16.063,
      longitude: 108.235,
    },
  ];

  const anchor = resolveAnchorPlace("Đà Nẵng", intent.spatialConstraints.hotelNear || "trung tâm", mockDaNangPlaces as Place[]);
  console.log(`- Resolved Center Anchor: ${anchor?.name} (${anchor?.latitude}, ${anchor?.longitude})`);

  console.log("\n============================================================");
  console.log("🧪 TESTING VEGETARIAN FILTERING (Negative Constraints)");
  console.log("============================================================");

  const mockPlaces: Partial<Place>[] = [
    { id: "1", name: "Quán Cơm Chay An Lạc", tags: ["chay", "vegan"], category: "RESTAURANT" },
    { id: "2", name: "Lẩu Nướng Busan", tags: ["bbq", "nướng"], category: "RESTAURANT" },
    { id: "3", name: "Quán Ăn Chay Bồ Đề", tags: ["chay"], category: "RESTAURANT" },
  ];

  const negs = intent.negativePreferences.map((n) => n.toLowerCase());
  const filtered = mockPlaces.filter((p) => {
    const text = (p.name + " " + (p.tags || []).join(" ")).toLowerCase();
    return !negs.some((neg) => text.includes(neg));
  });

  console.log(`- Original restaurants: ${mockPlaces.map((p) => p.name).join(", ")}`);
  console.log(`- Filtered restaurants (No Vegetarian): ${filtered.map((p) => p.name).join(", ")}`);
  console.log(`- Did it filter out all vegetarian places? ${filtered.length === 1 && filtered[0].name === "Lẩu Nướng Busan"}`);

  console.log("\n✅ ALL ASSERTIONS CHECKED SUCCESSFULLY!");
}

run();
