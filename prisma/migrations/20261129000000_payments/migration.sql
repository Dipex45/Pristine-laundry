-- Final price on the order, and who recorded each payment.
ALTER TABLE "orders" ADD COLUMN "quotedTotalKobo" INTEGER;
ALTER TABLE "orders" ADD CONSTRAINT orders_quoted_total_non_negative CHECK ("quotedTotalKobo" IS NULL OR "quotedTotalKobo" >= 0);
ALTER TABLE "payments" ADD COLUMN "recordedById" TEXT;
ALTER TABLE "payments" ADD COLUMN "customerReference" TEXT;
CREATE INDEX "payments_status_method_idx" ON "payments"("status", "method");
