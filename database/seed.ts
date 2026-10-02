import { PrismaClient, PlaceCategory } from "@prisma/client";
import fs from "fs";
import path from "path";
import { parse } from "csv-parse/sync";

// Chạy: cd backend && npm run seed
// Seed dữ liệu mẫu từ CSV cho môi trường dev/demo.
// Hỗ trợ cả places-template.csv (cũ) và places_seed.csv (từ VietMap API).
// Chống trùng lặp bằng slug unique (name-city) → upsert.

const prisma = new PrismaClient();

// ============================================================
// Mapping category string → Prisma PlaceCategory enum
// ============================================================
const CATEGORY_MAP: Record<string, PlaceCategory> = {
  // Prisma enum values (từ places-template.csv cũ)
  HOTEL: "HOTEL",
  RESTAURANT: "RESTAURANT",
  ATTRACTION: "ATTRACTION",
  ACTIVITY: "ACTIVITY",

  // VietMap seed values (từ places_seed.csv mới)
  hotel: "HOTEL",
  restaurant: "RESTAURANT",
  cafe: "RESTAURANT",
  bakery: "RESTAURANT",
  fast_food: "RESTAURANT",
  dessert: "RESTAURANT",
  bar: "RESTAURANT",
  other: "ACTIVITY",
};

function toSlug(name: string, city: string): string {
  return `${name}-${city}`
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // bỏ dấu tiếng Việt
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .replace(/[^a-zA-Z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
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

// Lưu subcategory gốc vào tags để recommendation engine sử dụng
function buildTags(rawCategory: string): string[] {
  const lower = rawCategory.toLowerCase();
  const tags: string[] = [lower];

  // Thêm tag phụ theo loại
  if (lower === "cafe") tags.push("coffee", "drinks");
  if (lower === "bakery") tags.push("dessert", "pastry");
  if (lower === "fast_food") tags.push("quick_meal", "budget");
  if (lower === "dessert") tags.push("sweet", "snack");
  if (lower === "bar") tags.push("drinks", "nightlife");

  return [...new Set(tags)];
}

async function seedFromCsv(csvPath: string, label: string) {
  if (!fs.existsSync(csvPath)) {
    console.log(`⏭️  Bỏ qua ${label} — file không tồn tại: ${csvPath}`);
    return 0;
  }

  const content = fs.readFileSync(csvPath, "utf-8");
  // Bỏ BOM nếu có (utf-8-sig)
  const cleanContent = content.replace(/^\uFEFF/, "");
  const rows = parse(cleanContent, { columns: true, skip_empty_lines: true });

  let count = 0;

  for (const row of rows as any[]) {
    const name = (row.name || "").trim();
    const city = (row.city || "").trim();
    if (!name || !city) continue;

    const slug = toSlug(name, city);
    const category = mapCategory(row.category || "other");
    const rawCategory = (row.category || "other").toLowerCase();

    // Xây dựng tags & details dựa trên loại gốc
    const tags = buildTags(rawCategory);
    const details: Record<string, any> = {};
    if (rawCategory !== category.toLowerCase()) {
      details.originalCategory = rawCategory;
    }

    await prisma.place.upsert({
      where: { slug },
      update: {
        // Cập nhật giá khi seed lại
        avgPriceVnd: row.avgPriceVnd ? Number(row.avgPriceVnd) : undefined,
        priceLevel: row.priceLevel ? Number(row.priceLevel) : undefined,
        priceSource: row.avgPriceVnd ? "MANUAL" : undefined,
        priceUpdatedAt: row.avgPriceVnd ? new Date() : undefined,
      },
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
        priceSource: row.avgPriceVnd ? "MANUAL" : null,
        priceUpdatedAt: row.avgPriceVnd ? new Date() : null,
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

  const dbDir = path.resolve(__dirname);

  // 1) Seed từ places-template.csv (dữ liệu demo gốc)
  const templateCount = await seedFromCsv(
    path.join(dbDir, "places-template.csv"),
    "places-template.csv"
  );
  console.log(`✅ places-template.csv: ${templateCount} records`);

  // 2) Seed từ places_seed.csv (dữ liệu VietMap API)
  const vietmapCount = await seedFromCsv(
    path.join(dbDir, "places_seed.csv"),
    "places_seed.csv"
  );
  console.log(`✅ places_seed.csv: ${vietmapCount} records`);

  // Tổng kết
  const total = await prisma.place.count();
  console.log(`\n🎉 Seed hoàn tất! Tổng cộng ${total} places trong database.\n`);
}

main()
  .catch((e) => {
    console.error("❌ Seed thất bại:", e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
