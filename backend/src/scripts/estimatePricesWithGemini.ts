import { estimatePricesForAllPlaces } from "../llm/priceEstimator";
import { prisma } from "../db/prismaClient";

// Chạy: npm run estimate:prices
// Ước lượng giá offline (KHÔNG grounding) cho toàn bộ Place chưa có avgPriceVnd —
// dùng làm baseline cho Recommendation Engine. Xem mục 5 trong docs/architecture.md.

estimatePricesForAllPlaces()
  .then(() => console.log("Hoàn tất ước lượng giá offline."))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
