import fs from "fs";
import { parse } from "csv-parse/sync";
import { prisma } from "../db/prismaClient";
import type { PlaceCategory } from "@prisma/client";

// Chạy: npm run import:places -- ../database/places-template.csv
// Cột CSV kỳ vọng: name,category,city,address,latitude,longitude,priceLevel,avgPriceVnd,description

interface CsvRow {
  name: string;
  category: PlaceCategory;
  city: string;
  address?: string;
  latitude?: string;
  longitude?: string;
  priceLevel?: string;
  avgPriceVnd?: string;
  description?: string;
}

async function main() {
  const filePath = process.argv[2];
  if (!filePath) {
    console.error("Cách dùng: npm run import:places -- <đường-dẫn-file.csv>");
    process.exit(1);
  }

  const csvContent = fs.readFileSync(filePath, "utf-8");
  const rows: CsvRow[] = parse(csvContent, { columns: true, skip_empty_lines: true });

  let count = 0;
  for (const row of rows) {
    await prisma.place.create({
      data: {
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
    count += 1;
  }

  console.log(`Đã import ${count} địa điểm từ ${filePath}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
