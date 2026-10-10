import dotenv from "dotenv";
dotenv.config();

import { extractIntent } from "../services/planner/intentAgent";
import { buildPlacePool, buildDayTemplates } from "../services/planner/candidatePool";
import { runPlanner } from "../services/planner/plannerAgent";

async function test() {
  const message = "Lên cho t cái lịch trình đi đà lạt tầm 1-2 ngày với tìm khách sạn nào gần gần chợ đêm với cả chắc xếp lịch sao cho đêm cả 2 ngày đi chợ đêm luôn đi chi phí thì chắc tầm trung trung thôi";
  console.log("1. Extracting Intent...");
  const intent = await extractIntent(message);
  console.log("Intent:", JSON.stringify(intent, null, 2));

  console.log("2. Building Pool...");
  const pool = await buildPlacePool(intent);
  console.log("Hotels:", pool.hotels.map(h => h.name));
  console.log("Attractions count:", pool.attractions.length);

  console.log("3. Building Templates...");
  const templates = buildDayTemplates(intent);
  console.log("Templates:", JSON.stringify(templates, null, 2));

  console.log("4. Running Planner...");
  const draft = await runPlanner(intent, pool, templates);
  console.log("Draft Plan:", JSON.stringify(draft, null, 2));
}

test().catch(console.error);
