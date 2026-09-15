import { PrismaClient } from "@prisma/client";
import fs from "fs";
import path from "path";
import { parse } from "csv-parse/sync";

// Chạy: cd backend && npm run seed
// Seed dữ liệu mẫu từ places-template.csv cho môi trường dev/demo.

const prisma = new PrismaClient();

async function main() {
  const csvPath = path.join(__dirname, "places-template.csv");
  const content = fs.readFileSync(csvPath, "utf-8");
  const rows = parse(content, { columns: true, skip_empty_lines: true });

  for (const row of rows as any[]) {
    await prisma.place.upsert({
      where: { id: `${row.name}-${row.city}`.replace(/\s+/g, "-").toLowerCase() },
      update: {},
      create: {
        id: `${row.name}-${row.city}`.replace(/\s+/g, "-").toLowerCase(),
        name: row.name,
        category: row.category,
        city: row.city,
        address: row.address || null,
        latitude: row.latitude ? Number(row.latitude) : null,
        longitude: row.longitude ? Number(row.longitude) : null,
        priceLevel: row.priceLevel ? Number(row.priceLevel) : null,
        avgPriceVnd: row.avgPriceVnd ? Number(row.avgPriceVnd) : null,
        priceSource: row.avgPriceVnd ? "MANUAL" : null,
        priceUpdatedAt: row.avgPriceVnd ? new Date() : null,
        description: row.description || null,
      },
    });
  }

  console.log("Seed hoàn tất.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
