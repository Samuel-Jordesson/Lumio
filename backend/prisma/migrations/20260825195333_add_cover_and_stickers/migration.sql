-- AlterTable
ALTER TABLE "users" ADD COLUMN     "coverImage" TEXT;

-- CreateTable
CREATE TABLE "stickers" (
    "id" TEXT NOT NULL,
    "image" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "stickers_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "stickers_userId_createdAt_idx" ON "stickers"("userId", "createdAt" DESC);

-- AddForeignKey
ALTER TABLE "stickers" ADD CONSTRAINT "stickers_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
