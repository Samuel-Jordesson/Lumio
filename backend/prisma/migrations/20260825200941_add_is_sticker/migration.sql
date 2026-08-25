-- AlterTable
ALTER TABLE "global_messages" ADD COLUMN     "isSticker" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "messages" ADD COLUMN     "isSticker" BOOLEAN NOT NULL DEFAULT false;
