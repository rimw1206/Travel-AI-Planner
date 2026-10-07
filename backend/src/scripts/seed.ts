import { PrismaClient, PlaceCategory, Prisma } from "@prisma/client";
import fs from "fs";
import path from "path";
import { parse } from "csv-parse/sync";
import dotenv from "dotenv";

dotenv.config();

const prisma = new PrismaClient();

const CATEGORY_MAP: Record<string, PlaceCategory> = {
  HOTEL: "HOTEL",
  RESTAURANT: "RESTAURANT",
  ATTRACTION: "ATTRACTION",
  ACTIVITY: "ACTIVITY",
  hotel: "HOTEL",
  restaurant: "RESTAURANT",
  cafe: "RESTAURANT",
  bakery: "RESTAURANT",
  fast_food: "RESTAURANT",
  dessert: "RESTAURANT",
  bar: "RESTAURANT",
  homestay: "HOTEL",
  resort: "HOTEL",
  attraction: "ATTRACTION",
  historical: "ATTRACTION",
  cultural: "ATTRACTION", // Changed to ATTRACTION per feedback
  other: "ACTIVITY",
};

function toSlug(name: string, city: string, lat?: string | null, lng?: string | null): string {
  const suffix = lat && lng ? `-${Number(lat).toFixed(4)}-${Number(lng).toFixed(4)}` : "";
  return `${name}-${city}${suffix}`
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .replace(/[^a-zA-Z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .toLowerCase()
    .slice(0, 200);
}

function mapCategory(raw: string): PlaceCategory {
  const mapped = CATEGORY_MAP[raw] || CATEGORY_MAP[raw.toUpperCase()];
  if (!mapped) {
    console.warn(`⚠️  Unknown category "${raw}", defaulting to ACTIVITY`);
    return "ACTIVITY";
  }
  return mapped;
}

function buildTags(rawCategory: string): string[] {
  const lower = rawCategory.toLowerCase();
  const tags: string[] = [lower];
  if (lower === "cafe") tags.push("coffee", "drinks");
  if (lower === "bakery") tags.push("dessert", "pastry");
  if (lower === "fast_food") tags.push("quick_meal", "budget");
  if (lower === "dessert") tags.push("sweet", "snack");
  if (lower === "bar") tags.push("drinks", "nightlife");
  return [...new Set(tags)];
}

async function seedFromCsv(csvPath: string, label: string, isTemplate: boolean = false) {
  if (!fs.existsSync(csvPath)) {
    console.log(`⏭️  Bỏ qua ${label} — file không tồn tại: ${csvPath}`);
    return 0;
  }

  const content = fs.readFileSync(csvPath, "utf-8");
  const cleanContent = content.replace(/^\uFEFF/, "");
  const rows = parse(cleanContent, { columns: true, skip_empty_lines: true });

  let count = 0;

  for (const row of rows as any[]) {
    const name = (row.name || "").trim();
    const city = (row.city || "").trim();
    if (!name || !city) continue;

    const slug = toSlug(name, city, row.latitude, row.longitude);
    const category = mapCategory(row.category || "other");
    const rawCategory = (row.category || "other").toLowerCase();

    const tags = buildTags(rawCategory);
    const details: Record<string, any> = {};
    if (rawCategory !== category.toLowerCase()) {
      details.originalCategory = rawCategory;
    }

    // Nếu là file template, ta update giá (nếu có). 
    // Nếu là file seed tự động, chỉ create, KHÔNG update giá (để tránh đè giá thật).
    const updateObj: Prisma.PlaceUpdateInput = isTemplate
      ? {
          avgPriceVnd: row.avgPriceVnd ? Number(row.avgPriceVnd) : undefined,
          priceLevel: row.priceLevel ? Number(row.priceLevel) : undefined,
          priceSource: row.avgPriceVnd ? "MANUAL" : undefined,
          priceUpdatedAt: row.avgPriceVnd ? new Date() : undefined,
        }
      : {};

    await prisma.place.upsert({
      where: { slug },
      update: updateObj,
      create: {
        name,
        slug,
        category,
        city,
        address: row.address || null,
        latitude: row.latitude ? Number(row.latitude) : null,
        longitude: row.longitude ? Number(row.longitude) : null,
        priceLevel: row.priceLevel ? Number(row.priceLevel) : null,
        avgPriceVnd: row.avgPriceVnd ? Number(row.avgPriceVnd) : null,
        priceSource: row.avgPriceVnd ? (isTemplate ? "MANUAL" : "ESTIMATED_LLM") : undefined,
        priceUpdatedAt: row.avgPriceVnd && isTemplate ? new Date() : null,
        description: row.description || null,
        tags,
        details: Object.keys(details).length > 0 ? details : undefined,
      },
    });

    count++;
  }

  return count;
}

async function main() {
  
  console.log("\n🌱 Bắt đầu seed dữ liệu...\n");

  const dbDir = path.resolve(__dirname, "../../../database");

  const templateCount = await seedFromCsv(
    path.join(dbDir, "places-template.csv"),
    "places-template.csv",
    true
  );
  console.log(`✅ places-template.csv: ${templateCount} records`);

  const seedFiles = fs
    .readdirSync(dbDir)
    .filter((f) => /^(places_seed|places_manual).*\.csv$/.test(f));

  for (const file of seedFiles) {
    // places_manual* = dữ liệu viết tay → giá là MANUAL (cập nhật được khi seed lại)
    const isManual = file.startsWith("places_manual");
    const n = await seedFromCsv(path.join(dbDir, file), file, isManual);
    console.log(`✅ ${file}: ${n} records`);
  }

  const total = await prisma.place.count();
  console.log(`\n🎉 Seed hoàn tất! Tổng cộng ${total} places trong database.\n`);
}

main()

  .catch((e) => {
    console.error("❌ Seed thất bại:", e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
