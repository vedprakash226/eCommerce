-- Preserve whether zero-valued order inputs were supplied or merely defaulted.
-- Profit estimates must not become exact simply because an unknown input is stored as zero.
ALTER TABLE "orders"
  ADD COLUMN "marketplace_fees_known" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "refunds_known" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "return_costs_known" BOOLEAN NOT NULL DEFAULT false;

-- The first live connector currently implements order ingestion only.
UPDATE "marketplaces"
SET "capabilities" = ARRAY['ORDERS']::"MarketplaceCapability"[]
WHERE "code" = 'AMAZON';

UPDATE "marketplace_connections"
SET "capabilities" = ARRAY['ORDERS']::"MarketplaceCapability"[]
WHERE "marketplace_id" IN (SELECT "id" FROM "marketplaces" WHERE "code" = 'AMAZON');

CREATE UNIQUE INDEX "import_jobs_seller_profile_id_marketplace_id_data_type_file_hash_key"
ON "import_jobs"("seller_profile_id", "marketplace_id", "data_type", "file_hash");

CREATE UNIQUE INDEX "sync_jobs_one_active_per_connection_data_type"
ON "sync_jobs"("connection_id", "data_type")
WHERE "status" IN ('PENDING', 'RUNNING');
