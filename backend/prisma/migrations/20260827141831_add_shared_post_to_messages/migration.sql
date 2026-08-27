-- AlterTable
ALTER TABLE "global_messages" ADD COLUMN     "sharedPostId" TEXT;

-- AlterTable
ALTER TABLE "messages" ADD COLUMN     "sharedPostId" TEXT;

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_sharedPostId_fkey" FOREIGN KEY ("sharedPostId") REFERENCES "posts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "global_messages" ADD CONSTRAINT "global_messages_sharedPostId_fkey" FOREIGN KEY ("sharedPostId") REFERENCES "posts"("id") ON DELETE SET NULL ON UPDATE CASCADE;
