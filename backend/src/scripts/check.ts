import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
prisma.$queryRawUnsafe(`SELECT name, COUNT(*) FROM "Place" GROUP BY name HAVING COUNT(*) > 1 ORDER BY 2 DESC`)
  .then(res => console.log('Duplicates:', res))
  .finally(() => prisma.$disconnect());
