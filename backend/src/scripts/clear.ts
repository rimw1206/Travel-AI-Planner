import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

async function clear() {
  console.log("Xóa data cũ...");
  await prisma.place.deleteMany();
  console.log("Xong!");
}

clear().finally(() => prisma.$disconnect());
