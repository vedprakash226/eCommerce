DROP INDEX "product_costs_seller_profile_id_product_id_marketplace_id_key";

CREATE UNIQUE INDEX "product_costs_seller_product_marketplace_effective_key"
ON "product_costs"("seller_profile_id", "product_id", "marketplace_id", "effective_from");
