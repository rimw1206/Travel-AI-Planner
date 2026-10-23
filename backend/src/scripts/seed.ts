import { PrismaClient, PlaceCategory, Prisma } from "@prisma/client";
import fs from "fs";
import path from "path";
import { parse } from "csv-parse/sync";
import dotenv from "dotenv";
import bcrypt from "bcryptjs";
import { inferPlaceFeatures } from "../services/planner/poiEnricher";
import { SEED_PLACES } from "./seed/placesData";
import { SEED_USERS } from "./seed/usersData";
import { SEED_TRIPS } from "./seed/tripsData";
import { SEED_POSTS, SEED_REVIEWS } from "./seed/communityData";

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
  if (!mapped) return "ACTIVITY";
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

/**
 * Làm sạch dữ liệu cũ để nạp mới toàn bộ cơ sở dữ liệu mẫu chuyên nghiệp
 */
async function cleanDatabase() {
  console.log("🧹 Đang dọn dẹp dữ liệu cũ...");
  await prisma.reviewHelpful.deleteMany();
  await prisma.review.deleteMany();
  await prisma.comment.deleteMany();
  await prisma.postLike.deleteMany();
  await prisma.post.deleteMany();
  await prisma.itineraryItem.deleteMany();
  await prisma.itineraryDay.deleteMany();
  await prisma.itinerary.deleteMany();
  await prisma.place.deleteMany();
  console.log("✨ Đã dọn dẹp sạch sẽ các bảng phụ thuộc.");
}

/**
 * Seed danh sách Users (Admin, Demo, các thành viên cộng đồng)
 */
async function seedUsers() {
  console.log("\n👤 1. Khởi tạo danh sách người dùng...");
  const userMap = new Map<string, string>();

  for (const u of SEED_USERS) {
    const passwordHash = await bcrypt.hash(u.passwordPlain, 10);
    const user = await prisma.user.upsert({
      where: { email: u.email },
      update: {
        name: u.name,
        role: u.role,
        passwordHash,
      },
      create: {
        email: u.email,
        name: u.name,
        role: u.role,
        passwordHash,
      },
    });
    userMap.set(u.email, user.id);
    console.log(`   + [${u.role}] ${u.name} (${u.email}) - Mật khẩu: ${u.passwordPlain}`);
  }

  return userMap;
}

/**
 * Seed bộ địa điểm mẫu cao cấp (SEED_PLACES)
 */
async function seedCuratedPlaces() {
  console.log("\n📍 2. Khởi tạo danh mục địa điểm chất lượng cao...");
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

  console.log(`   → Đã nạp ${count} địa điểm chất lượng cao vào CSDL.`);
  return count;
}

/**
 * Đọc thêm từ các file CSV bổ sung nếu chưa tồn tại
 */
async function seedFromCsv(csvPath: string, label: string) {
  if (!fs.existsSync(csvPath)) {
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

    // Nếu địa điểm đã được nạp bởi danh sách curated, không ghi đè hình ảnh và thông tin đẹp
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

/**
 * Nạp các chuyến đi mẫu hoàn chỉnh (Itinerary + Day + Item) cho user demo
 */
async function seedTrips(userMap: Map<string, string>) {
  console.log("\n🗺️  3. Khởi tạo các chuyến đi mẫu (Chuyến đi của tôi)...");
  const demoUserId = userMap.get("demo@travel.ai");
  if (!demoUserId) {
    console.warn("⚠️ Không tìm thấy user demo@travel.ai");
    return;
  }

  // Lấy toàn bộ danh sách địa điểm để map ID
  const allPlaces = await prisma.place.findMany({
    select: { id: true, name: true, city: true, category: true, avgPriceVnd: true },
  });

  const findPlace = (placeName?: string) => {
    if (!placeName) return null;
    const cleanSearch = placeName.trim().toLowerCase();
    return allPlaces.find(
      (p) =>
        p.name.toLowerCase() === cleanSearch ||
        p.name.toLowerCase().includes(cleanSearch) ||
        cleanSearch.includes(p.name.toLowerCase())
    );
  };

  for (const trip of SEED_TRIPS) {
    const createdItinerary = await prisma.itinerary.create({
      data: {
        userId: demoUserId,
        title: trip.title,
        city: trip.city,
        days: trip.days,
        people: trip.people,
        totalBudgetVnd: trip.totalBudgetVnd,
        budgetCapVnd: trip.budgetCapVnd,
        isPublic: trip.isPublic ?? true,
        shareSlug: trip.shareSlug,
      },
    });

    for (const day of trip.itineraryDays) {
      const createdDay = await prisma.itineraryDay.create({
        data: {
          itineraryId: createdItinerary.id,
          dayIndex: day.dayIndex,
          estimatedCostVnd: day.estimatedCostVnd,
        },
      });

      for (let i = 0; i < day.items.length; i++) {
        const item = day.items[i];
        const matchedPlace = findPlace(item.placeName);

        await prisma.itineraryItem.create({
          data: {
            itineraryDayId: createdDay.id,
            placeId: matchedPlace?.id || null,
            order: i + 1,
            startTime: item.startTime,
            estimatedCostVnd: item.estimatedCostVnd,
            title: item.title,
            description: item.description,
            category: item.category,
            includedInPackage: item.includedInPackage ?? false,
          },
        });
      }
    }

    console.log(`   + Đã tạo chuyến đi: "${trip.title}" (${trip.days} ngày, ${trip.totalBudgetVnd.toLocaleString("vi-VN")} đ)`);
  }
}

/**
 * Nạp dữ liệu Cộng đồng (Bài viết, Bình luận, Đánh giá, Like, Helpful)
 */
async function seedCommunity(userMap: Map<string, string>) {
  console.log("\n💬 4. Khởi tạo bài viết, bình luận & đánh giá cộng đồng...");

  // 1. Posts & Comments
  for (const postData of SEED_POSTS) {
    const authorId = userMap.get(postData.userEmail) || userMap.get("lan.nguyen@travel.ai")!;
    const post = await prisma.post.create({
      data: {
        userId: authorId,
        title: postData.title,
        content: postData.content,
        city: postData.city,
        days: postData.days,
        budgetVnd: postData.budgetVnd,
        tags: postData.tags,
        images: postData.images || [],
        featured: postData.featured,
        likes: postData.likes,
      },
    });

    // Likes giả lập
    for (const [, uid] of userMap) {
      if (uid !== authorId) {
        await prisma.postLike.create({
          data: { postId: post.id, userId: uid },
        }).catch(() => {});
      }
    }

    // Comments
    for (const commentData of postData.comments) {
      const commentUserId = userMap.get(commentData.userEmail) || authorId;
      await prisma.comment.create({
        data: {
          postId: post.id,
          userId: commentUserId,
          content: commentData.content,
        },
      });
    }

    console.log(`   + Bài viết: "${post.title}" (${postData.comments.length} bình luận)`);
  }

  // 2. Reviews
  console.log("\n⭐ 5. Khởi tạo đánh giá địa điểm (Reviews)...");
  const allPlaces = await prisma.place.findMany({ select: { id: true, name: true } });

  let reviewCount = 0;
  for (const rev of SEED_REVIEWS) {
    const place = allPlaces.find(
      (p) =>
        p.name.toLowerCase() === rev.placeName.toLowerCase() ||
        p.name.toLowerCase().includes(rev.placeName.toLowerCase()) ||
        rev.placeName.toLowerCase().includes(p.name.toLowerCase())
    );

    const reviewerId = userMap.get(rev.userEmail);
    if (!place || !reviewerId) continue;

    const createdReview = await prisma.review.create({
      data: {
        placeId: place.id,
        userId: reviewerId,
        rating: rev.rating,
        comment: rev.comment,
        status: rev.status,
        helpful: rev.helpful,
      },
    });

    // Tạo lượt helpful vote mẫu
    if (rev.helpful > 0) {
      const otherUsers = Array.from(userMap.values()).filter((uid) => uid !== reviewerId);
      for (let i = 0; i < Math.min(rev.helpful, otherUsers.length); i++) {
        await prisma.reviewHelpful.create({
          data: { reviewId: createdReview.id, userId: otherUsers[i] },
        }).catch(() => {});
      }
    }

    reviewCount++;
  }

  console.log(`   → Đã tạo ${reviewCount} đánh giá chi tiết (${SEED_REVIEWS.filter(r => r.status === "PENDING").length} chờ duyệt, còn lại đã duyệt).`);

  // 3. Tính toán lại rating trung bình cho Place từ review APPROVED
  console.log("\n📊 6. Đồng bộ điểm đánh giá (Rating) cho địa điểm...");
  for (const place of allPlaces) {
    const reviews = await prisma.review.findMany({
      where: { placeId: place.id, status: "APPROVED" },
      select: { rating: true },
    });
    if (reviews.length > 0) {
      const avg = reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length;
      await prisma.place.update({
        where: { id: place.id },
        data: { rating: Math.round(avg * 10) / 10 },
      });
    }
  }
  console.log("   → Đã cập nhật xong rating trung bình.");
}

async function main() {
  const targetCity = process.argv[2]?.trim().toLowerCase();

  console.log("\n🚀 ========================================================");
  console.log("🌟 BẮT ĐẦU SEED TOÀN DIỆN CƠ SỞ DỮ LIỆU TRAVEL AI PLANNER");
  console.log("========================================================\n");

  if (!targetCity) {
    await cleanDatabase();
  }

  // 1. Seed Users
  const userMap = await seedUsers();

  // 2. Seed Curated Places
  await seedCuratedPlaces();

  // 3. Đọc thêm CSV trong thư mục database nếu có
  const dbDir = path.resolve(__dirname, "../../../database");
  if (fs.existsSync(dbDir)) {
    let seedFiles = fs
      .readdirSync(dbDir)
      .filter((f) => /^(places_seed|places_manual).*\.csv$/.test(f));

    if (targetCity) {
      const cleanTarget = targetCity.replace(/[-_\s]/g, "");
      seedFiles = seedFiles.filter((f) => f.replace(/[-_\s]/g, "").includes(cleanTarget));
    }

    for (const file of seedFiles) {
      const n = await seedFromCsv(path.join(dbDir, file), file);
      if (n > 0) {
        console.log(`   + Đã nạp thêm ${n} địa điểm từ file: ${file}`);
      }
    }
  }

  // 4. Seed Trips
  if (!targetCity) {
    await seedTrips(userMap);
    await seedCommunity(userMap);
  }

  const totalPlaces = await prisma.place.count();
  const totalTrips = await prisma.itinerary.count();
  const totalPosts = await prisma.post.count();
  const totalReviews = await prisma.review.count();

  console.log("\n🎉 ========================================================");
  console.log("✅ SEED DỮ LIỆU HOÀN TẤT THÀNH CÔNG VƯỢT TRỘI!");
  console.log("========================================================");
  console.log(`📍 Tổng số địa điểm (Places):    ${totalPlaces}`);
  console.log(`🗺️  Tổng số chuyến đi (Trips):     ${totalTrips}`);
  console.log(`📝 Tổng số bài viết (Posts):     ${totalPosts}`);
  console.log(`⭐ Tổng số đánh giá (Reviews):   ${totalReviews}`);
  console.log("========================================================\n");
}

main()
  .catch((e) => {
    console.error("❌ Seed thất bại:", e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
