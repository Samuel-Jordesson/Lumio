-- CreateTable
CREATE TABLE "global_messages" (
    "id" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "global_messages_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "global_messages_createdAt_idx" ON "global_messages"("createdAt" DESC);

-- AddForeignKey
ALTER TABLE "global_messages" ADD CONSTRAINT "global_messages_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
