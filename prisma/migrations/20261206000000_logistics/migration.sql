-- Rider jobs (one pickup and one delivery per order), and links + email outbox for customer updates.
-- AlterTable
ALTER TABLE "delivery_schedules" ADD COLUMN     "acceptedAt" TIMESTAMP(3),
ADD COLUMN     "assignedById" TEXT,
ADD COLUMN     "note" TEXT,
ADD COLUMN     "startedAt" TIMESTAMP(3),
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "notifications" ADD COLUMN     "emailedAt" TIMESTAMP(3),
ADD COLUMN     "link" TEXT,
ADD COLUMN     "orderId" TEXT;

-- AlterTable
ALTER TABLE "pickup_schedules" ADD COLUMN     "acceptedAt" TIMESTAMP(3),
ADD COLUMN     "assignedById" TEXT,
ADD COLUMN     "note" TEXT,
ADD COLUMN     "startedAt" TIMESTAMP(3),
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- CreateIndex
CREATE UNIQUE INDEX "delivery_schedules_orderId_key" ON "delivery_schedules"("orderId");

-- CreateIndex
CREATE INDEX "delivery_schedules_riderId_status_idx" ON "delivery_schedules"("riderId", "status");

-- CreateIndex
CREATE INDEX "notifications_emailedAt_createdAt_idx" ON "notifications"("emailedAt", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "pickup_schedules_orderId_key" ON "pickup_schedules"("orderId");

-- CreateIndex
CREATE INDEX "pickup_schedules_riderId_status_idx" ON "pickup_schedules"("riderId", "status");

-- AddForeignKey
ALTER TABLE "pickup_schedules" ADD CONSTRAINT "pickup_schedules_riderId_fkey" FOREIGN KEY ("riderId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_schedules" ADD CONSTRAINT "delivery_schedules_riderId_fkey" FOREIGN KEY ("riderId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

