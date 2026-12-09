-- AlterEnum
ALTER TYPE "SecurityEventType" ADD VALUE 'ADMIN_VIEWED_USER';

-- AlterTable
ALTER TABLE "SecurityEvent" ADD COLUMN     "actorId" TEXT;

-- CreateIndex
CREATE INDEX "SecurityEvent_actorId_createdAt_idx" ON "SecurityEvent"("actorId", "createdAt");

-- AddForeignKey
ALTER TABLE "SecurityEvent" ADD CONSTRAINT "SecurityEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
