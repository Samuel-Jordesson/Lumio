-- O chat geral deixa de ser uma sala única e passa a ser uma entre várias.
--
-- O SQL gerado pelo Prisma adicionava `roomId NOT NULL` de uma vez, o que
-- falharia com mensagens já existentes. Aqui a coluna entra nula, as mensagens
-- antigas são movidas para uma sala "Chat geral" criada na hora, e só então a
-- coluna vira obrigatória.

-- CreateTable
CREATE TABLE "chat_rooms" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "chat_rooms_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "chat_rooms_name_key" ON "chat_rooms"("name");

-- AddForeignKey
ALTER TABLE "chat_rooms" ADD CONSTRAINT "chat_rooms_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Sala padrão, que recebe todo o histórico do chat geral antigo.
INSERT INTO "chat_rooms" ("id", "name", "description")
VALUES ('room_geral', 'Chat geral', 'Todo mundo do Lumio conversa aqui.');

-- DropIndex
DROP INDEX "global_messages_createdAt_idx";

-- AlterTable: nula primeiro, para não quebrar com linhas existentes.
ALTER TABLE "global_messages" ADD COLUMN "roomId" TEXT;

-- Backfill do histórico.
UPDATE "global_messages" SET "roomId" = 'room_geral' WHERE "roomId" IS NULL;

-- Agora sim, obrigatória.
ALTER TABLE "global_messages" ALTER COLUMN "roomId" SET NOT NULL;

-- CreateIndex
CREATE INDEX "global_messages_roomId_createdAt_idx" ON "global_messages"("roomId", "createdAt" DESC);

-- AddForeignKey
ALTER TABLE "global_messages" ADD CONSTRAINT "global_messages_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "chat_rooms"("id") ON DELETE CASCADE ON UPDATE CASCADE;
