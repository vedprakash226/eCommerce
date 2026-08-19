ALTER TABLE "product_cost_recalculations"
ADD COLUMN "cursor_item_id" TEXT,
ADD COLUMN "retry_after" TIMESTAMP(3),
ADD COLUMN "failed_at" TIMESTAMP(3),
ADD COLUMN "last_error" VARCHAR(128);

ALTER TABLE "subscriptions"
ADD COLUMN "reconciliation_locked_at" TIMESTAMP(3);

CREATE INDEX "subscriptions_reconciliation_claim_idx"
ON "subscriptions"("reconciliation_locked_at", "provider_updated_at");
