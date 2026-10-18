-- AlterTable
ALTER TABLE "Itinerary" ADD COLUMN     "isPublic" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "shareSlug" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Itinerary_shareSlug_key" ON "Itinerary"("shareSlug");

