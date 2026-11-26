-- AlterTable
ALTER TABLE "Place" ADD COLUMN IF NOT EXISTS "embedding" vector(768);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "place_embedding_idx" ON "Place" USING hnsw ("embedding" vector_cosine_ops);
