-- AlterTable
ALTER TABLE "global_messages" ADD COLUMN     "replyToId" TEXT;

-- AlterTable
ALTER TABLE "messages" ADD COLUMN     "replyToId" TEXT;

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_replyToId_fkey" FOREIGN KEY ("replyToId") REFERENCES "messages"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "global_messages" ADD CONSTRAINT "global_messages_replyToId_fkey" FOREIGN KEY ("replyToId") REFERENCES "global_messages"("id") ON DELETE SET NULL ON UPDATE CASCADE;
