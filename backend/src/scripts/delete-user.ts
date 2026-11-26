/**
 * Script xóa tài khoản theo email để tiện test đăng ký lại.
 *
 * Cách dùng (chạy trong thư mục backend/):
 *   npm run user:delete -- user@example.com
 *   hoặc:
 *   npx tsx src/scripts/delete-user.ts user@example.com
 */
import "dotenv/config";
import { prisma } from "../db/prismaClient";

const PROTECTED_EMAILS = new Set(["admin@travel.ai", "guest@travel.ai"]);

async function main() {
  const args = process.argv.slice(2);
  const force = args.includes("--force");
  const emailArg = args.find((a) => !a.startsWith("--"));

  if (!emailArg) {
    console.error("❌ Vui lòng truyền email cần xóa.");
    console.log("   Ví dụ: npm run user:delete -- test@gmail.com");
    process.exit(1);
  }

  const email = emailArg.trim().toLowerCase();

  if (PROTECTED_EMAILS.has(email) && !force) {
    console.error(`⛔ Tài khoản "${email}" là tài khoản hệ thống được bảo vệ. Nếu chắc chắn muốn xóa, hãy thêm cờ --force.`);
    process.exit(1);
  }

  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, email: true, name: true, role: true, isEmailVerified: true },
  });

  if (!user) {
    console.log(`ℹ️ Không tìm thấy tài khoản nào có email "${email}".`);
    process.exit(0);
  }

  const result = await prisma.$transaction(async (tx) => {
    const deletedReviews = await tx.review.deleteMany({ where: { userId: user.id } });
    const deletedPosts = await tx.post.deleteMany({ where: { userId: user.id } });
    const deletedItineraries = await tx.itinerary.deleteMany({ where: { userId: user.id } });
    await tx.user.delete({ where: { id: user.id } });

    return {
      reviews: deletedReviews.count,
      posts: deletedPosts.count,
      itineraries: deletedItineraries.count,
    };
  });

  console.log(`✅ Đã xóa vĩnh viễn tài khoản "${user.email}" (id: ${user.id}, name: ${user.name ?? "N/A"}).`);
  console.log(`   Đã dọn dẹp dữ liệu liên quan: ${result.itineraries} lịch trình, ${result.posts} bài viết, ${result.reviews} đánh giá.`);
}

main()
  .catch((err) => {
    console.error("❌ Lỗi khi xóa tài khoản:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
