ALTER TABLE "subscriptions"
ADD COLUMN "checkout_operation_id" TEXT,
ADD COLUMN "checkout_operation_status" VARCHAR(16),
ADD COLUMN "checkout_requested_plan" "SubscriptionPlan",
ADD COLUMN "checkout_requested_at" TIMESTAMP(3);

CREATE INDEX "subscriptions_checkout_operation_status_checkout_requested_at_idx"
ON "subscriptions"("checkout_operation_status", "checkout_requested_at");
