-- Order history and the audit log can only be added to. Nobody (not even the app) can
-- change or delete a past entry. This is what makes the record trustworthy in a dispute.

CREATE OR REPLACE FUNCTION pristine_block_changes() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION '% is append-only: rows cannot be changed or deleted', TG_TABLE_NAME;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER order_status_history_append_only
  BEFORE UPDATE OR DELETE ON "order_status_history"
  FOR EACH ROW EXECUTE FUNCTION pristine_block_changes();

CREATE TRIGGER audit_logs_append_only
  BEFORE UPDATE OR DELETE ON "audit_logs"
  FOR EACH ROW EXECUTE FUNCTION pristine_block_changes();

-- Money and counts can never go negative by mistake.
ALTER TABLE "service_prices" ADD CONSTRAINT service_prices_non_negative CHECK ("unitPriceKobo" IS NULL OR "unitPriceKobo" >= 0);
ALTER TABLE "payments" ADD CONSTRAINT payments_positive CHECK ("amountKobo" > 0);
ALTER TABLE "refunds" ADD CONSTRAINT refunds_positive CHECK ("amountKobo" > 0);
ALTER TABLE "expenses" ADD CONSTRAINT expenses_positive CHECK ("amountKobo" > 0);
ALTER TABLE "order_items" ADD CONSTRAINT order_items_quantity_positive CHECK ("quantity" > 0);
ALTER TABLE "reviews" ADD CONSTRAINT reviews_rating_range CHECK ("rating" BETWEEN 1 AND 5);
