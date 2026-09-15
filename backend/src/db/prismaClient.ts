import { PrismaClient } from "@prisma/client";

// Prisma client dùng chung toàn app — tránh mở nhiều connection pool khi hot reload
declare global {
  // eslint-disable-next-line no-var
  var __prisma: PrismaClient | undefined;
}

export const prisma = global.__prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== "production") {
  global.__prisma = prisma;
}
