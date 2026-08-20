-- First public release supports API-backed Flipkart and Meesho only.
-- Existing Amazon/CSV connection data is removed with the retired providers.
DELETE FROM "notifications" WHERE "type" = 'IMPORT_FAILURE';
DROP TABLE IF EXISTS "import_row_errors";
DROP TABLE IF EXISTS "import_jobs";
ALTER TABLE "seller_profiles" DROP COLUMN IF EXISTS "notify_import_failures";

DELETE FROM "oauth_states" WHERE "provider" IN ('AMAZON', 'CSV');
DELETE FROM "product_cost_recalculations"
WHERE "marketplace_id" IN (SELECT "id" FROM "marketplaces" WHERE "code" IN ('AMAZON', 'CSV'));
DELETE FROM "product_costs"
WHERE "marketplace_id" IN (SELECT "id" FROM "marketplaces" WHERE "code" IN ('AMAZON', 'CSV'));
DELETE FROM "marketplace_connections"
WHERE "marketplace_id" IN (SELECT "id" FROM "marketplaces" WHERE "code" IN ('AMAZON', 'CSV'));
DELETE FROM "marketplaces" WHERE "code" IN ('AMAZON', 'CSV');

UPDATE "marketplaces"
SET "display_name" = 'Flipkart', "capabilities" = ARRAY['ORDERS']::"MarketplaceCapability"[], "api_enabled" = true
WHERE "code" = 'FLIPKART';
UPDATE "marketplaces"
SET "display_name" = 'Meesho', "capabilities" = ARRAY['ORDERS']::"MarketplaceCapability"[], "api_enabled" = true
WHERE "code" = 'MEESHO';

ALTER TYPE "MarketplaceCode" RENAME TO "MarketplaceCode_legacy";
CREATE TYPE "MarketplaceCode" AS ENUM ('FLIPKART', 'MEESHO');
ALTER TABLE "marketplaces" ALTER COLUMN "code" TYPE "MarketplaceCode" USING "code"::text::"MarketplaceCode";
ALTER TABLE "oauth_states" ALTER COLUMN "provider" TYPE "MarketplaceCode" USING "provider"::text::"MarketplaceCode";
DROP TYPE "MarketplaceCode_legacy";

ALTER TYPE "NotificationType" RENAME TO "NotificationType_legacy";
CREATE TYPE "NotificationType" AS ENUM ('ORDER_ATTENTION', 'SYNC_FAILURE', 'HIGH_RETURN_RATE', 'SETTLEMENT_MISMATCH', 'CONNECTION_EXPIRED');
ALTER TABLE "notifications" ALTER COLUMN "type" TYPE "NotificationType" USING "type"::text::"NotificationType";
DROP TYPE "NotificationType_legacy";

DROP TYPE IF EXISTS "ImportStatus";
