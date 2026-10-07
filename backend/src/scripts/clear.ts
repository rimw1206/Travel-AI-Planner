import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

// Xóa theo thứ tự FK: ItineraryItem và Review trỏ tới Place với onDelete RESTRICT,
// nên phải xóa chúng trước khi xóa Place. Giữ lại User, Post, Itinerary, ItineraryDay.
async function clear() {
  console.log("Xóa data cũ...");

  const items = await prisma.itineraryItem.deleteMany();
  const reviews = await prisma.review.deleteMany();
  const places = await prisma.place.deleteMany();

  console.log(
    `Đã xóa: ItineraryItem=${items.count}, Review=${reviews.count}, Place=${places.count}`
  );
  console.log("Xong!");
}

clear()
  .catch((e) => {
    console.error("❌ Clear thất bại:", e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
