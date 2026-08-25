-- AlterTable
ALTER TABLE "global_messages" ADD COLUMN     "image" TEXT,
ALTER COLUMN "content" SET DEFAULT '';

-- AlterTable
ALTER TABLE "messages" ADD COLUMN     "image" TEXT,
ALTER COLUMN "content" SET DEFAULT '';
