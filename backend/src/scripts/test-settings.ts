import { getSystemSettings, saveSystemSettings } from "../services/settingsService";
import { prisma } from "../db/prismaClient";

async function test() {
  console.log("1. Lấy settings hiện tại/mặc định:");
  const s1 = await getSystemSettings();
  console.log(JSON.stringify(s1, null, 2));

  console.log("\n2. Cập nhật settings mới vào PostgreSQL:");
  const s2 = await saveSystemSettings({
    defaultBudgetVnd: 6_000_000,
    priceFreshnessDays: 45,
    budgetSplit: {
      hotel: 45,
      restaurant: 25,
      attraction: 15,
      activity: 15,
    },
  });
  console.log(JSON.stringify(s2, null, 2));

  console.log("\n3. Kiểm tra bản ghi trực tiếp trong bảng SystemSetting:");
  const row = await prisma.systemSetting.findUnique({ where: { key: "system_config" } });
  console.log("DB Row:", JSON.stringify(row, null, 2));

  console.log("\n4. Khôi phục lại mặc định ban đầu:");
  await saveSystemSettings({
    defaultBudgetVnd: 5_000_000,
    priceFreshnessDays: 30,
    budgetSplit: {
      hotel: 40,
      restaurant: 30,
      attraction: 15,
      activity: 15,
    },
  });
  console.log("✅ Đã test thành công cả luồng đọc và ghi SystemSetting!");
}

test()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
