-- DropIndex: Bỏ unique index để cho phép một user gửi nhiều đánh giá cho cùng một địa điểm
DROP INDEX IF EXISTS "Review_placeId_userId_key";

-- CreateIndex: Thêm normal index để tối ưu truy vấn danh sách đánh giá của user theo địa điểm
CREATE INDEX IF NOT EXISTS "Review_placeId_userId_idx" ON "Review"("placeId", "userId");

-- AlterTable: Thêm cột likes cho Comment
ALTER TABLE "Comment" ADD COLUMN IF NOT EXISTS "likes" INTEGER NOT NULL DEFAULT 0;

-- CreateTable: Bảng lưu tương tác thích bình luận (CommentLike)
CREATE TABLE IF NOT EXISTS "CommentLike" (
    "id" TEXT NOT NULL,
    "commentId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CommentLike_pkey" PRIMARY KEY ("id")
);

-- CreateIndex: Đảm bảo mỗi user chỉ like 1 bình luận tối đa 1 lần
CREATE UNIQUE INDEX IF NOT EXISTS "CommentLike_commentId_userId_key" ON "CommentLike"("commentId", "userId");

-- AddForeignKey: Khóa ngoại liên kết tới Comment và User
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CommentLike_commentId_fkey') THEN
        ALTER TABLE "CommentLike" ADD CONSTRAINT "CommentLike_commentId_fkey" FOREIGN KEY ("commentId") REFERENCES "Comment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CommentLike_userId_fkey') THEN
        ALTER TABLE "CommentLike" ADD CONSTRAINT "CommentLike_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;
