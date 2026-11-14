import { PrismaClient, PlaceCategory } from "@prisma/client";
import fs from "fs";
import path from "path";
import { parse } from "csv-parse/sync";
import dotenv from "dotenv";
import { inferPlaceFeatures } from "../services/planner/poiEnricher";
import { SEED_PLACES } from "./seed/placesData";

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
  cultural: "ATTRACTION",
  other: "ACTIVITY",
};

function toSlug(name: string, city: string, lat?: string | number | null, lng?: string | number | null): string {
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
  return mapped || "ACTIVITY";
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

async function upsertCuratedPlaces() {
  console.log("📍 1. Nạp và đồng bộ danh mục địa điểm chất lượng cao (SEED_PLACES)...");
  let count = 0;

  for (const p of SEED_PLACES) {
    const slug = toSlug(p.name, p.city, p.latitude, p.longitude);
    const enrichedFeatures = inferPlaceFeatures({
      name: p.name,
      category: p.category,
      tags: p.tags,
      description: p.description,
    });

    const mergedFeatures = {
      ...(enrichedFeatures || {}),
      ...(p.features || {}),
    };

    await prisma.place.upsert({
      where: { slug },
      update: {
        name: p.name,
        category: p.category,
        city: p.city,
        address: p.address,
        latitude: p.latitude,
        longitude: p.longitude,
        priceLevel: p.priceLevel,
        avgPriceVnd: p.avgPriceVnd,
        priceSource: "MANUAL",
        priceUpdatedAt: new Date(),
        description: p.description,
        images: p.images as any,
        openingHours: p.openingHours as any,
        tags: p.tags,
        rating: p.rating,
        avgDuration: p.avgDuration,
        features: mergedFeatures as any,
      },
      create: {
        name: p.name,
        slug,
        category: p.category,
        city: p.city,
        address: p.address,
        latitude: p.latitude,
        longitude: p.longitude,
        priceLevel: p.priceLevel,
        avgPriceVnd: p.avgPriceVnd,
        priceSource: "MANUAL",
        priceUpdatedAt: new Date(),
        description: p.description,
        images: p.images as any,
        openingHours: p.openingHours as any,
        tags: p.tags,
        rating: p.rating,
        avgDuration: p.avgDuration,
        features: mergedFeatures as any,
      },
    });

    count++;
  }

  console.log(`   → Hoàn tất đồng bộ ${count} địa điểm chất lượng cao.`);
  return count;
}

async function upsertFromCsv(csvPath: string, label: string) {
  if (!fs.existsSync(csvPath)) return 0;

  const content = fs.readFileSync(csvPath, "utf-8");
  const cleanContent = content.replace(/^\uFEFF/, "");
  const rows = parse(cleanContent, { columns: true, skip_empty_lines: true });

  let count = 0;

  for (const row of rows as any[]) {
    const name = (row.name || "").trim();
    const city = (row.city || "").trim();
    if (!name || !city) continue;

    const slug = toSlug(name, city, row.latitude, row.longitude);

    const existing = await prisma.place.findUnique({ where: { slug } });
    if (existing) continue;

    const category = mapCategory(row.category || "other");
    const rawCategory = (row.category || "other").toLowerCase();
    const tags = buildTags(rawCategory);

    const features = inferPlaceFeatures({
      name,
      category,
      tags,
      description: row.description,
    });

    await prisma.place.create({
      data: {
        name,
        slug,
        category,
        city,
        address: row.address || null,
        latitude: row.latitude ? Number(row.latitude) : null,
        longitude: row.longitude ? Number(row.longitude) : null,
        priceLevel: row.priceLevel ? Number(row.priceLevel) : 1,
        avgPriceVnd: row.avgPriceVnd ? Number(row.avgPriceVnd) : null,
        priceSource: "MANUAL",
        priceUpdatedAt: new Date(),
        description: row.description || null,
        tags,
        features: features as any,
        rating: 4.5,
      },
    });

    count++;
  }

  return count;
}

async function main() {
  console.log("\n========================================================");
  console.log("🌟 BẮT ĐẦU ĐỒNG BỘ DỮ LIỆU ĐỊA ĐIỂM DU LỊCH CÁC THÀNH PHỐ");
  console.log("========================================================\n");

  await upsertCuratedPlaces();

  const dbDir = path.resolve(__dirname, "../../../database");
  if (fs.existsSync(dbDir)) {
    const seedFiles = fs
      .readdirSync(dbDir)
      .filter((f) => /^(places_seed|places_manual).*\.csv$/.test(f));

    for (const file of seedFiles) {
      const n = await upsertFromCsv(path.join(dbDir, file), file);
      if (n > 0) {
        console.log(`   + Đã nạp thêm ${n} địa điểm từ file: ${file}`);
      }
    }
  }

  console.log("\n📊 THỐNG KÊ ĐỊA ĐIỂM THEO THÀNH PHỐ SAU KHI ĐỒNG BỘ:");
  const cities = [
    "Đà Lạt",
    "Đà Nẵng",
    "Hà Nội",
    "TP. Hồ Chí Minh",
    "Phú Quốc",
    "Sa Pa",
    "Ninh Bình",
    "Quy Nhơn",
    "Vũng Tàu",
    "Hạ Long",
    "Cần Thơ",
    "Nha Trang",
    "Hội An",
    "Huế",
  ];

  for (const c of cities) {
    const total = await prisma.place.count({ where: { city: c } });
    const attractions = await prisma.place.count({ where: { city: c, category: "ATTRACTION" } });
    const restaurants = await prisma.place.count({ where: { city: c, category: "RESTAURANT" } });
    const hotels = await prisma.place.count({ where: { city: c, category: "HOTEL" } });
    const activities = await prisma.place.count({ where: { city: c, category: "ACTIVITY" } });

    console.log(
      `   + ${c.padEnd(16)}: ${String(total).padStart(3)} điểm (Tham quan: ${attractions}, Ẩm thực: ${restaurants}, Khách sạn: ${hotels}, Hoạt động: ${activities})`
    );
  }

  const grandTotal = await prisma.place.count();
  console.log("\n========================================================");
  console.log(`✅ TỔNG CỘNG ĐỊA ĐIỂM TRONG CSDL: ${grandTotal}`);
  console.log("========================================================\n");
}

main()
  .catch((e) => {
    console.error("❌ Lỗi khi đồng bộ địa điểm:", e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
