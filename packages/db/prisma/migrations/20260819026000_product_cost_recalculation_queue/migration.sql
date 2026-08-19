CREATE TABLE "product_cost_recalculations" (
    "id" TEXT NOT NULL,
    "seller_profile_id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "marketplace_id" TEXT NOT NULL,
    "requested_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "locked_at" TIMESTAMP(3),
    "cursor_order_id" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "revision" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "product_cost_recalculations_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "product_cost_recalculations_identity_key"
ON "product_cost_recalculations"("seller_profile_id", "product_id", "marketplace_id");

CREATE INDEX "product_cost_recalculations_claim_idx"
ON "product_cost_recalculations"("locked_at", "requested_at");

ALTER TABLE "product_cost_recalculations"
ADD CONSTRAINT "product_cost_recalculations_seller_profile_id_fkey"
FOREIGN KEY ("seller_profile_id") REFERENCES "seller_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "product_cost_recalculations"
ADD CONSTRAINT "product_cost_recalculations_product_id_fkey"
FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "product_cost_recalculations"
ADD CONSTRAINT "product_cost_recalculations_marketplace_id_fkey"
FOREIGN KEY ("marketplace_id") REFERENCES "marketplaces"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
