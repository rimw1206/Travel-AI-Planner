import { PrismaClient, PlaceCategory, Prisma } from "@prisma/client";
import fs from "fs";
import path from "path";
import { parse } from "csv-parse/sync";
import dotenv from "dotenv";
import bcrypt from "bcryptjs";
import { inferPlaceFeatures } from "../services/planner/poiEnricher";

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

    const features = inferPlaceFeatures({
      name,
      category,
      tags,
      description: row.description,
    });

    const updateObj: Prisma.PlaceUpdateInput = {
      avgPriceVnd: row.avgPriceVnd !== undefined && row.avgPriceVnd !== "" ? Number(row.avgPriceVnd) : undefined,
      priceLevel: row.priceLevel ? Number(row.priceLevel) : undefined,
      priceSource: isTemplate ? "MANUAL" : "ESTIMATED_LLM",
      priceUpdatedAt: new Date(),
      features: features as any,
    };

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
        features: features as any,
        details: Object.keys(details).length > 0 ? details : undefined,
      },
    });

    count++;
  }

  return count;
}

async function seedUsers() {
  const demoPassword = "Demo@12345";
  const adminPassword = "Admin@12345";

  const demo = await prisma.user.upsert({
    where: { email: "demo@travel.ai" },
    update: {},
    create: {
      email: "demo@travel.ai",
      name: "Người dùng demo",
      passwordHash: await bcrypt.hash(demoPassword, 10),
      role: "USER",
    },
  });

  const admin = await prisma.user.upsert({
    where: { email: "admin@travel.ai" },
    update: { role: "ADMIN" },
    create: {
      email: "admin@travel.ai",
      name: "Quản trị viên",
      passwordHash: await bcrypt.hash(adminPassword, 10),
      role: "ADMIN",
    },
  });

  // Chuyển các chuyến đi sẵn có (thuộc user cũ/placeholder) sang user demo
  const moved = await prisma.itinerary.updateMany({
    where: { userId: { notIn: [demo.id, admin.id] } },
    data: { userId: demo.id },
  });

  console.log(`👤 users: demo@travel.ai (${demoPassword}) / admin@travel.ai (${adminPassword})`);
  console.log(`   → chuyển ${moved.count} chuyến đi cũ sang user demo`);
}

/**
 * Dữ liệu cộng đồng: user tác giả, review (approved + vài pending cho hàng đợi
 * admin) và bài viết bảng tin. Idempotent — đã có dữ liệu thì bỏ qua.
 */
async function seedCommunity() {
  const authors = [
    { email: "lan@travel.ai", name: "Lan Nguyễn" },
    { email: "minh@travel.ai", name: "Minh Trần" },
  ];
  const users = [] as { id: string; name: string | null }[];
  for (const a of authors) {
    const u = await prisma.user.upsert({
      where: { email: a.email },
      update: {},
      create: { email: a.email, name: a.name, passwordHash: await bcrypt.hash("Community@123", 10), role: "USER" },
    });
    users.push(u);
  }
  const demo = await prisma.user.findUnique({ where: { email: "demo@travel.ai" } });
  if (demo) users.unshift(demo);

  // ---- Reviews: tối đa 3 địa điểm mỗi thành phố, đa đều category ----
  const reviewCount = await prisma.review.count();
  if (reviewCount === 0) {
    const places = await prisma.place.findMany({
      orderBy: [{ city: "asc" }, { name: "asc" }],
      select: { id: true, category: true, city: true },
    });
    const perCity = new Map<string, number>();
    const picked: typeof places = [];
    for (const p of places) {
      const n = perCity.get(p.city) ?? 0;
      if (n < 3) {
        picked.push(p);
        perCity.set(p.city, n + 1);
      }
    }

    const comments: Record<string, string[]> = {
      RESTAURANT: [
        "Đồ ăn ngon, giá hợp lý, phục vụ nhanh. Sẽ quay lại lần sau!",
        "Món đặc sản đúng vị, không gian sạch sẽ. Đi buổi trưa hơi đông.",
      ],
      HOTEL: [
        "Phòng sạch, nhân viên thân thiện, vị trí tiện đi bộ ra trung tâm.",
        "Giá ổn cho sinh viên, ban công nhìn ra phố cổ rất đẹp.",
      ],
      ATTRACTION: [
        "View đẹp, đáng để ghé. Nên đi buổi sáng cho mát và ít người.",
        "Kiến trúc ấn tượng, chụp ảnh lên hình đẹp. Vé vào cổng hợp lý.",
      ],
      ACTIVITY: [
        "Trải nghiệm thú vị, hướng dẫn viên nhiệt tình và an toàn.",
        "Hoạt động vui, phù hợp cho nhóm bạn. Nên đặt trước cuối tuần.",
      ],
    };

    for (let i = 0; i < picked.length; i++) {
      const p = picked[i];
      const pool = comments[p.category] ?? comments.ATTRACTION;
      await prisma.review.create({
        data: {
          placeId: p.id,
          userId: users[i % users.length].id,
          rating: [5, 4, 5, 3, 4][i % 5],
          comment: pool[i % pool.length],
          // 2review đầu để PENDING cho hàng đợiadmin, còn lại APPROVED
          status: i < 2 ? "PENDING" : "APPROVED",
          helpful: (i * 3) % 13,
        },
      });
    }
    console.log(`   → ${picked.length} reviews (2 pending, ${picked.length - 2} approved)`);
  } else {
    console.log(`   → đã có ${reviewCount} reviews, bỏ qua`);
  }

  // ---- Posts: bảng tin cộng đồng ----
  const postCount = await prisma.post.count();
  if (postCount === 0) {
    const posts = [
      {
        title: "3 ngày 2 đêm ở Hội An với 3 triệu đồng",
        content:
          "Mình vừa đi Hội An 3 ngày 2 đêm, tổng chi phí khoảng 3 triệu/người. Buổi sáng đi chợ, chiều đạp xe quanh đê, tối đi hội đèn lồng. Ăn uống chủ quán cơm gà và cao lầu — mỗi bữa dưới 50k. Gợi ý: đặt phòng sớm ở khu vực Cẩm Phô cho yên tĩnh.",
        city: "Hội An", days: 3, budgetVnd: 3_000_000, tags: ["budget", "phố cổ", "ăn uống"], featured: true,
        likes: 48, comments: 12,
      },
      {
        title: "Lịch trình Huế 2 ngày ghé Đại Nội + Chùa Thiên Mụ",
        content:
          "Huế hợp cho chuyến đi 2 ngày. Ngày 1: Đại Nội, sông Hương, ăn bún Huế ở Đông Ba. Ngày 2: Chùa Thiên Mụ, lăng Khải Định, nếu còn thời gian ghé thêm lăng Tự Đức buổi chiều cho mát.",
        city: "Huế", days: 2, budgetVnd: 2_200_000, tags: ["văn hóa", "lịch sử"], featured: false,
        likes: 31, comments: 7,
      },
      {
        title: "Nha Trang 3 ngày: tắm biển + đảo khỉ + food tour",
        content:
          "Nha Trang đẹp nhất từ tháng 2 đến tháng 8. Ngày tắm biển Trung tâm, ngày đi đảo khỉ, tối còn lại ngồi ăn hải sản đường Trần Phú. Nếu đi 4 người thuê xe máy chia đôi, tiết kiệm khá nhiều.",
        city: "Nha Trang", days: 3, budgetVnd: 4_500_000, tags: ["biển", "đảo", "food tour"], featured: false,
        likes: 26, comments: 5,
      },
      {
        title: "Đà Lạt mùa nào đẹp? Gợi ý lịch trình 4 ngày cho couple",
        content:
          "Đà Lạt quanh năm mát, nhưng đẹp nhất là mùa hoa (tháng 1-3). Lịch trình 4 ngày của bọn mình: trung tâm + Hồ Xuân Hương, Langbiang, làng Cù Lần, cuối cùng là cà phê view đồi. Đêm lạnh dưới 15 độ nên mang áo ấm.",
        city: "Đà Lạt", days: 4, budgetVnd: 5_000_000, tags: ["couple", "cà phê", "check-in"], featured: false,
        likes: 40, comments: 9,
      },
      {
        title: "Ăn gì ở Đà Nẵng buổi tối? Top 5 quán dân bản địa",
        content:
          "Bánh tráng cuốn thịt heo ở đường Hải Triều, bún chả cá gần chợ Cồn, nem lụi Nguyễn Văn Thuyết, ốc hút ven biển, và chè trái cây chợ đêm. Tổng cộng chưa tới 300k cho cả nhóm 4 người.",
        city: "Đà Nẵng", days: 1, budgetVnd: 300_000, tags: ["ăn uống", "đêm"], featured: false,
        likes: 19, comments: 4,
      },
      {
        title: "Backpacking Hà Nội – Sài Gòn trong 5 ngày với 5 triệu",
        content:
          "Ngân sách 5 triệu cho 5 ngày gồm vé tàu lửa Bắc – Nam giường nằm (khoảng 1.2 triệu), phần còn lại ở hostel và ăn đường phố. Gợi ý: giữ 1 ngày trống cho việc đi dạo tùy hứng, đừng xếp lịch quá chặt.",
        city: "Hà Nội", days: 5, budgetVnd: 5_000_000, tags: ["balo", "tàu hỏa", "budget"], featured: false,
        likes: 35, comments: 11,
      },
    ];

    for (let i = 0; i < posts.length; i++) {
      const p = posts[i];
      await prisma.post.create({
        data: {
          userId: users[i % users.length].id,
          title: p.title,
          content: p.content,
          city: p.city,
          days: p.days,
          budgetVnd: p.budgetVnd,
          tags: p.tags,
          featured: p.featured,
          likes: p.likes,
        },
      });
    }
    console.log(`   → ${posts.length} posts (1 featured)`);
  } else {
    console.log(`   → đã có ${postCount} posts, bỏ qua`);
  }

  // ---- Comments: bình luận thật (thay cho cột bộ đếm giả đã bỏ) ----
  const commentCount = await prisma.comment.count();
  if (commentCount === 0) {
    const posts = await prisma.post.findMany({ select: { id: true }, orderBy: { createdAt: "asc" } });
    const pool = [
      "Kinh nghiệm hay, mình đi đúng lịch trình này tháng trước luôn!",
      "Cảm ơn bạn đã chia sẻ chi tiết tới từng khoản như vậy.",
      "Cho mình hỏi đặt phòng khu vực này có dễ không ạ?",
      "Mình thêm 1 địa điểm nữa gần đây: quán cà phê view đồi, rất đáng.",
      "Ngân sách này hợp lý quá, lên kế hoạch cho cuối tháng này luôn.",
      "Đi bộ ở khu này buổi tối mát lắm, đi sau6 giờ là vừa vã.",
      "Ảnh check-in đẹp vậy, chụp bằng điện thoại hay máy ảnh vậy?",
      "Mình đã đi mùa này, trời mưa nhẹ nhưng vẫn vui, nhớ mang áo mưa.",
    ];
    let created = 0;
    for (let p = 0; p < posts.length; p++) {
      const n = 2 + (p % 3); //2-4 comment/bài
      for (let i = 0; i < n; i++) {
        await prisma.comment.create({
          data: {
            postId: posts[p].id,
            userId: users[(p + i) % users.length].id,
            content: pool[(p * 3 + i) % pool.length],
          },
        });
        created++;
      }
    }
    console.log(`   → ${created} comments`);
  } else {
    console.log(`   → đã có ${commentCount} comments, bỏ qua`);
  }
}

async function main() {
  const targetCity = process.argv[2]?.trim().toLowerCase();

  console.log("\n🌱 Bắt đầu seed dữ liệu...\n");
  if (targetCity) {
    console.log(`🎯 Chế độ lọc theo thành phố: "${targetCity}"`);
  }

  const dbDir = path.resolve(__dirname, "../../../database");

  let seedFiles = fs
    .readdirSync(dbDir)
    .filter((f) => /^(places_seed|places_manual).*\.csv$/.test(f));

  if (targetCity) {
    const cleanTarget = targetCity.replace(/[-_\s]/g, "");
    seedFiles = seedFiles.filter((f) => f.replace(/[-_\s]/g, "").includes(cleanTarget));
    if (seedFiles.length === 0) {
      console.warn(`⚠️ Không tìm thấy file CSV nào khớp với "${targetCity}" trong database/`);
    }
  } else {
    const templateCount = await seedFromCsv(
      path.join(dbDir, "places-template.csv"),
      "places-template.csv",
      true
    );
    console.log(`✅ places-template.csv: ${templateCount} records`);
  }

  for (const file of seedFiles) {
    // places_manual* = dữ liệu viết tay → giá là MANUAL (cập nhật được khi seed lại)
    const isManual = file.startsWith("places_manual");
    const n = await seedFromCsv(path.join(dbDir, file), file, isManual);
    console.log(`✅ ${file}: ${n} records`);
  }

  const total = await prisma.place.count();
  if (!targetCity) {
    console.log(`\n✅ Seed users...`);
    await seedUsers();
    console.log(`✅ Seed cộng đồng (review + post)...`);
    await seedCommunity();
  }
  console.log(`\n🎉 Seed hoàn tất! Tổng cộng ${total} places trong database.\n`);
}

main()

  .catch((e) => {
    console.error("❌ Seed thất bại:", e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
