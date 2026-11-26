/**
 * seedEmbeddings.ts — Đồng bộ Vector Embeddings (pgvector) cho toàn bộ địa điểm.
 * 
 * Chạy lệnh:
 *   npm --prefix backend run seed:embeddings
 *   hoặc: npx --prefix backend ts-node src/scripts/seedEmbeddings.ts
 */
import path from "path";
import dotenv from "dotenv";
dotenv.config({ path: path.resolve(__dirname, "../../.env") });
dotenv.config();

import { prisma } from "../db/prismaClient";
import {
  formatPlaceForEmbedding,
  generateBatchEmbeddings,
  isEmbeddingAvailable,
} from "../services/embeddingService";

async function main() {
  console.log("========================================================");
  console.log("🚀 KHỞI ĐỘNG ĐỒNG BỘ VECTOR EMBEDDINGS (PGVECTOR)");
  console.log("========================================================\n");

  if (!isEmbeddingAvailable()) {
    console.error("❌ Chưa cấu hình GEMINI_API_KEY trong file .env!");
    console.log("👉 Bạn hãy truy cập https://aistudio.google.com lấy API Key miễn phí (0đ),");
    console.log("   sau đó thêm vào backend/.env: GEMINI_API_KEY=\"AIza...\" rồi chạy lại nhé.\n");
    process.exit(1);
  }

  // 1. Tạo Extension và Cột vector(768) trong PostgreSQL
  console.log("📦 1. Kiểm tra Extension vector & cấu trúc bảng...");
  try {
    await prisma.$executeRawUnsafe(`CREATE EXTENSION IF NOT EXISTS vector;`);
    await prisma.$executeRawUnsafe(`ALTER TABLE "Place" ADD COLUMN IF NOT EXISTS "embedding" vector(768);`);
    try {
      await prisma.$executeRawUnsafe(
        `CREATE INDEX IF NOT EXISTS "place_embedding_idx" ON "Place" USING hnsw ("embedding" vector_cosine_ops);`
      );
    } catch {
      // HNSW index có thể cần bản pgvector mới hơn, nếu lỗi thì bỏ qua index ban đầu
    }
    console.log("   ✅ Đã sẵn sàng cột 'embedding vector(768)' trong bảng Place.\n");
  } catch (err: any) {
    console.error("❌ Lỗi chuẩn bị cơ sở dữ liệu:", err.message);
    process.exit(1);
  }

  // 2. Lấy danh sách địa điểm chưa có vector
  console.log("🔍 2. Quét các địa điểm cần tạo vector...");
  const places = await prisma.$queryRawUnsafe<
    Array<{
      id: string;
      name: string;
      category: string;
      description: string | null;
      tags: string[];
      address: string | null;
    }>
  >(`SELECT id, name, category, description, tags, address FROM "Place" WHERE "embedding" IS NULL;`);

  if (places.length === 0) {
    console.log("✨ Toàn bộ địa điểm trong CSDL đã có vector đầy đủ! Không cần sinh thêm.\n");
    return;
  }

  console.log(`   → Tìm thấy ${places.length} địa điểm cần sinh embedding vector.\n`);

  // 3. Tiến hành sinh vector theo từng batch
  console.log("🧠 3. Đang gọi Google Gemini Embedding (768 chiều)...");
  const BATCH_SIZE = 5;
  let successCount = 0;

  for (let i = 0; i < places.length; i += BATCH_SIZE) {
    const chunk = places.slice(i, i + BATCH_SIZE);
    const texts = chunk.map((p) => formatPlaceForEmbedding(p));

    process.stdout.write(`   Processing [${i + 1} - ${Math.min(i + BATCH_SIZE, places.length)} / ${places.length}]... `);
    const vectors = await generateBatchEmbeddings(texts, BATCH_SIZE);

    let batchSaved = 0;
    for (let j = 0; j < chunk.length; j++) {
      const vec = vectors[j];
      if (vec && vec.length === 768) {
        const vecStr = `[${vec.join(",")}]`;
        await prisma.$executeRawUnsafe(
          `UPDATE "Place" SET "embedding" = $1::vector WHERE id = $2;`,
          vecStr,
          chunk[j].id
        );
        batchSaved++;
        successCount++;
      }
    }
    console.log(`✅ Đã lưu ${batchSaved}/${chunk.length} vectors`);
  }

  console.log("\n========================================================");
  console.log(`🎉 HOÀN TẤT ĐỒNG BỘ: ${successCount} / ${places.length} địa điểm đã có vector!`);
  console.log("========================================================\n");
}

main()
  .catch((err) => {
    console.error("Lỗi script seed embeddings:", err);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
