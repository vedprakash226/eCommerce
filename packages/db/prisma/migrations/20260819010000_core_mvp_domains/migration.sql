-- CreateEnum
CREATE TYPE "MarketplaceCode" AS ENUM ('AMAZON', 'FLIPKART', 'MEESHO', 'CSV');

-- CreateEnum
CREATE TYPE "MarketplaceCapability" AS ENUM ('ORDERS', 'RETURNS', 'SETTLEMENTS', 'PRODUCTS', 'INVENTORY');

-- CreateEnum
CREATE TYPE "ConnectionStatus" AS ENUM ('PENDING', 'CONNECTED', 'DISCONNECTED', 'REAUTH_REQUIRED', 'SYNC_FAILED');

-- CreateEnum
CREATE TYPE "SyncDataType" AS ENUM ('ORDERS', 'RETURNS', 'SETTLEMENTS');

-- CreateEnum
CREATE TYPE "SyncStatus" AS ENUM ('IDLE', 'RUNNING', 'SUCCEEDED', 'FAILED');

-- CreateEnum
CREATE TYPE "SyncJobStatus" AS ENUM ('PENDING', 'RUNNING', 'COMPLETED', 'FAILED');

-- CreateEnum
CREATE TYPE "OrderStatus" AS ENUM ('PENDING', 'CONFIRMED', 'SHIPPED', 'DELIVERED', 'CANCELLED', 'RETURNED', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "ReturnStatus" AS ENUM ('REQUESTED', 'APPROVED', 'IN_TRANSIT', 'RECEIVED', 'REFUNDED', 'REJECTED', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "ReturnType" AS ENUM ('CUSTOMER_RETURN', 'RTO');

-- CreateEnum
CREATE TYPE "ReconciliationStatus" AS ENUM ('MATCHED', 'PENDING', 'MISMATCH', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "ImportStatus" AS ENUM ('PROCESSING', 'COMPLETED', 'PARTIAL', 'FAILED');

-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('ORDER_ATTENTION', 'SYNC_FAILURE', 'HIGH_RETURN_RATE', 'SETTLEMENT_MISMATCH', 'CONNECTION_EXPIRED', 'IMPORT_FAILURE');

-- CreateEnum
CREATE TYPE "NotificationSeverity" AS ENUM ('INFO', 'WARNING', 'CRITICAL');

-- CreateEnum
CREATE TYPE "SubscriptionPlan" AS ENUM ('TRIAL', 'MONTHLY', 'ANNUAL');

-- CreateEnum
CREATE TYPE "SubscriptionStatus" AS ENUM ('TRIALING', 'ACTIVE', 'PAST_DUE', 'CANCELLED', 'EXPIRED');

-- AlterTable
ALTER TABLE "seller_profiles" ADD COLUMN     "notify_import_failures" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "notify_settlement_mismatch" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "notify_sync_failures" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "marketplaces" (
    "id" TEXT NOT NULL,
    "code" "MarketplaceCode" NOT NULL,
    "display_name" TEXT NOT NULL,
    "capabilities" "MarketplaceCapability"[],
    "api_enabled" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "marketplaces_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "marketplace_connections" (
    "id" TEXT NOT NULL,
    "seller_profile_id" TEXT NOT NULL,
    "marketplace_id" TEXT NOT NULL,
    "external_seller_id" TEXT,
    "display_name" TEXT NOT NULL,
    "status" "ConnectionStatus" NOT NULL DEFAULT 'PENDING',
    "capabilities" "MarketplaceCapability"[],
    "last_health_check_at" TIMESTAMP(3),
    "last_successful_sync_at" TIMESTAMP(3),
    "last_error_code" TEXT,
    "last_error_message" TEXT,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "marketplace_connections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "marketplace_credentials" (
    "id" TEXT NOT NULL,
    "connection_id" TEXT NOT NULL,
    "ciphertext" TEXT NOT NULL,
    "iv" TEXT NOT NULL,
    "auth_tag" TEXT NOT NULL,
    "key_version" INTEGER NOT NULL DEFAULT 1,
    "expires_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "marketplace_credentials_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sync_states" (
    "id" TEXT NOT NULL,
    "connection_id" TEXT NOT NULL,
    "data_type" "SyncDataType" NOT NULL,
    "status" "SyncStatus" NOT NULL DEFAULT 'IDLE',
    "cursor" TEXT,
    "last_started_at" TIMESTAMP(3),
    "last_succeeded_at" TIMESTAMP(3),
    "last_failed_at" TIMESTAMP(3),
    "consecutive_failures" INTEGER NOT NULL DEFAULT 0,
    "retry_after" TIMESTAMP(3),
    "error_code" TEXT,
    "error_message" TEXT,

    CONSTRAINT "sync_states_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sync_jobs" (
    "id" TEXT NOT NULL,
    "connection_id" TEXT NOT NULL,
    "data_type" "SyncDataType" NOT NULL,
    "status" "SyncJobStatus" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "scheduled_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "locked_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "error_code" TEXT,
    "error_message" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sync_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "products" (
    "id" TEXT NOT NULL,
    "seller_profile_id" TEXT NOT NULL,
    "master_sku" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "products_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "marketplace_products" (
    "id" TEXT NOT NULL,
    "seller_profile_id" TEXT NOT NULL,
    "marketplace_id" TEXT NOT NULL,
    "connection_id" TEXT NOT NULL,
    "product_id" TEXT,
    "external_product_id" TEXT,
    "sku" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "marketplace_products_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_costs" (
    "id" TEXT NOT NULL,
    "seller_profile_id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "marketplace_id" TEXT NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "currency" VARCHAR(3) NOT NULL DEFAULT 'INR',
    "effective_from" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "product_costs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "orders" (
    "id" TEXT NOT NULL,
    "seller_profile_id" TEXT NOT NULL,
    "marketplace_id" TEXT NOT NULL,
    "connection_id" TEXT NOT NULL,
    "external_order_id" TEXT NOT NULL,
    "order_date" TIMESTAMP(3) NOT NULL,
    "status" "OrderStatus" NOT NULL DEFAULT 'UNKNOWN',
    "currency" VARCHAR(3) NOT NULL DEFAULT 'INR',
    "revenue" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "marketplace_fees" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "refunds" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "return_costs" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "product_costs" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "estimated_profit" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "profit_is_estimated" BOOLEAN NOT NULL DEFAULT true,
    "settlement_status" "ReconciliationStatus" NOT NULL DEFAULT 'UNKNOWN',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_items" (
    "id" TEXT NOT NULL,
    "order_id" TEXT NOT NULL,
    "product_id" TEXT,
    "external_item_id" TEXT NOT NULL,
    "sku" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unit_price" DECIMAL(14,2) NOT NULL,
    "marketplace_fees" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "refunds" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "return_costs" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "product_cost" DECIMAL(14,2),
    "estimated_profit" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "profit_is_estimated" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "order_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "returns" (
    "id" TEXT NOT NULL,
    "seller_profile_id" TEXT NOT NULL,
    "marketplace_id" TEXT NOT NULL,
    "connection_id" TEXT NOT NULL,
    "order_id" TEXT NOT NULL,
    "order_item_id" TEXT,
    "external_return_id" TEXT NOT NULL,
    "return_date" TIMESTAMP(3) NOT NULL,
    "status" "ReturnStatus" NOT NULL DEFAULT 'UNKNOWN',
    "type" "ReturnType" NOT NULL DEFAULT 'CUSTOMER_RETURN',
    "reason" TEXT,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "refund_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "estimated_loss" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "returns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "settlements" (
    "id" TEXT NOT NULL,
    "seller_profile_id" TEXT NOT NULL,
    "marketplace_id" TEXT NOT NULL,
    "connection_id" TEXT NOT NULL,
    "external_settlement_id" TEXT NOT NULL,
    "settlement_date" TIMESTAMP(3) NOT NULL,
    "period_start" TIMESTAMP(3),
    "period_end" TIMESTAMP(3),
    "currency" VARCHAR(3) NOT NULL DEFAULT 'INR',
    "expected_amount" DECIMAL(14,2) NOT NULL,
    "received_amount" DECIMAL(14,2),
    "fees" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "difference" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "status" "ReconciliationStatus" NOT NULL DEFAULT 'UNKNOWN',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "settlements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "settlement_lines" (
    "id" TEXT NOT NULL,
    "settlement_id" TEXT NOT NULL,
    "order_id" TEXT,
    "external_line_id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "description" TEXT,
    "amount" DECIMAL(14,2) NOT NULL,

    CONSTRAINT "settlement_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "import_jobs" (
    "id" TEXT NOT NULL,
    "seller_profile_id" TEXT NOT NULL,
    "marketplace_id" TEXT NOT NULL,
    "data_type" "SyncDataType" NOT NULL,
    "file_name" TEXT NOT NULL,
    "file_hash" TEXT NOT NULL,
    "status" "ImportStatus" NOT NULL,
    "total_rows" INTEGER NOT NULL DEFAULT 0,
    "processed_rows" INTEGER NOT NULL DEFAULT 0,
    "failed_rows" INTEGER NOT NULL DEFAULT 0,
    "mapping" JSONB,
    "error_summary" TEXT,
    "completed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "import_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "import_row_errors" (
    "id" TEXT NOT NULL,
    "import_job_id" TEXT NOT NULL,
    "row_number" INTEGER NOT NULL,
    "code" TEXT NOT NULL,
    "message" TEXT NOT NULL,

    CONSTRAINT "import_row_errors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" TEXT NOT NULL,
    "seller_profile_id" TEXT NOT NULL,
    "type" "NotificationType" NOT NULL,
    "severity" "NotificationSeverity" NOT NULL DEFAULT 'WARNING',
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "href" TEXT,
    "source_entity_id" TEXT,
    "dedupe_key" TEXT NOT NULL,
    "read_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subscriptions" (
    "id" TEXT NOT NULL,
    "seller_profile_id" TEXT NOT NULL,
    "plan" "SubscriptionPlan" NOT NULL DEFAULT 'TRIAL',
    "status" "SubscriptionStatus" NOT NULL DEFAULT 'TRIALING',
    "provider" VARCHAR(32),
    "external_subscription_id" TEXT,
    "trial_ends_at" TIMESTAMP(3),
    "current_period_start" TIMESTAMP(3),
    "current_period_end" TIMESTAMP(3),
    "cancel_at_period_end" BOOLEAN NOT NULL DEFAULT false,
    "cancelled_at" TIMESTAMP(3),
    "provider_updated_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "billing_webhook_events" (
    "id" TEXT NOT NULL,
    "provider_event_id" TEXT NOT NULL,
    "event_type" TEXT NOT NULL,
    "payload_hash" TEXT NOT NULL,
    "processed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "billing_webhook_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" TEXT NOT NULL,
    "seller_profile_id" TEXT,
    "user_id" TEXT,
    "action" TEXT NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" TEXT,
    "request_id" TEXT,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "oauth_states" (
    "id" TEXT NOT NULL,
    "seller_profile_id" TEXT NOT NULL,
    "provider" "MarketplaceCode" NOT NULL,
    "token_hash" TEXT NOT NULL,
    "redirect_to" TEXT NOT NULL DEFAULT '/settings/marketplaces',
    "expires_at" TIMESTAMP(3) NOT NULL,
    "consumed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "oauth_states_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "marketplaces_code_key" ON "marketplaces"("code");

-- CreateIndex
CREATE INDEX "marketplace_connections_seller_profile_id_status_idx" ON "marketplace_connections"("seller_profile_id", "status");

-- CreateIndex
CREATE INDEX "marketplace_connections_marketplace_id_idx" ON "marketplace_connections"("marketplace_id");

-- CreateIndex
CREATE UNIQUE INDEX "marketplace_connections_seller_profile_id_marketplace_id_ex_key" ON "marketplace_connections"("seller_profile_id", "marketplace_id", "external_seller_id");

-- CreateIndex
CREATE UNIQUE INDEX "marketplace_credentials_connection_id_key" ON "marketplace_credentials"("connection_id");

-- CreateIndex
CREATE INDEX "sync_states_status_retry_after_idx" ON "sync_states"("status", "retry_after");

-- CreateIndex
CREATE UNIQUE INDEX "sync_states_connection_id_data_type_key" ON "sync_states"("connection_id", "data_type");

-- CreateIndex
CREATE INDEX "sync_jobs_status_scheduled_at_idx" ON "sync_jobs"("status", "scheduled_at");

-- CreateIndex
CREATE INDEX "sync_jobs_connection_id_created_at_idx" ON "sync_jobs"("connection_id", "created_at");

-- CreateIndex
CREATE INDEX "products_seller_profile_id_name_idx" ON "products"("seller_profile_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "products_seller_profile_id_master_sku_key" ON "products"("seller_profile_id", "master_sku");

-- CreateIndex
CREATE INDEX "marketplace_products_seller_profile_id_marketplace_id_sku_idx" ON "marketplace_products"("seller_profile_id", "marketplace_id", "sku");

-- CreateIndex
CREATE INDEX "marketplace_products_product_id_idx" ON "marketplace_products"("product_id");

-- CreateIndex
CREATE UNIQUE INDEX "marketplace_products_connection_id_sku_key" ON "marketplace_products"("connection_id", "sku");

-- CreateIndex
CREATE INDEX "product_costs_seller_profile_id_marketplace_id_idx" ON "product_costs"("seller_profile_id", "marketplace_id");

-- CreateIndex
CREATE UNIQUE INDEX "product_costs_seller_profile_id_product_id_marketplace_id_key" ON "product_costs"("seller_profile_id", "product_id", "marketplace_id");

-- CreateIndex
CREATE INDEX "orders_seller_profile_id_order_date_idx" ON "orders"("seller_profile_id", "order_date" DESC);

-- CreateIndex
CREATE INDEX "orders_seller_profile_id_marketplace_id_order_date_idx" ON "orders"("seller_profile_id", "marketplace_id", "order_date" DESC);

-- CreateIndex
CREATE INDEX "orders_seller_profile_id_status_order_date_idx" ON "orders"("seller_profile_id", "status", "order_date" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "orders_connection_id_external_order_id_key" ON "orders"("connection_id", "external_order_id");

-- CreateIndex
CREATE INDEX "order_items_sku_idx" ON "order_items"("sku");

-- CreateIndex
CREATE INDEX "order_items_product_id_idx" ON "order_items"("product_id");

-- CreateIndex
CREATE UNIQUE INDEX "order_items_order_id_external_item_id_key" ON "order_items"("order_id", "external_item_id");

-- CreateIndex
CREATE INDEX "returns_seller_profile_id_return_date_idx" ON "returns"("seller_profile_id", "return_date" DESC);

-- CreateIndex
CREATE INDEX "returns_seller_profile_id_marketplace_id_return_date_idx" ON "returns"("seller_profile_id", "marketplace_id", "return_date" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "returns_connection_id_external_return_id_key" ON "returns"("connection_id", "external_return_id");

-- CreateIndex
CREATE INDEX "settlements_seller_profile_id_settlement_date_idx" ON "settlements"("seller_profile_id", "settlement_date" DESC);

-- CreateIndex
CREATE INDEX "settlements_seller_profile_id_marketplace_id_settlement_dat_idx" ON "settlements"("seller_profile_id", "marketplace_id", "settlement_date" DESC);

-- CreateIndex
CREATE INDEX "settlements_seller_profile_id_status_idx" ON "settlements"("seller_profile_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "settlements_connection_id_external_settlement_id_key" ON "settlements"("connection_id", "external_settlement_id");

-- CreateIndex
CREATE INDEX "settlement_lines_order_id_idx" ON "settlement_lines"("order_id");

-- CreateIndex
CREATE UNIQUE INDEX "settlement_lines_settlement_id_external_line_id_key" ON "settlement_lines"("settlement_id", "external_line_id");

-- CreateIndex
CREATE INDEX "import_jobs_seller_profile_id_created_at_idx" ON "import_jobs"("seller_profile_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "import_jobs_status_created_at_idx" ON "import_jobs"("status", "created_at");

-- CreateIndex
CREATE INDEX "import_row_errors_import_job_id_row_number_idx" ON "import_row_errors"("import_job_id", "row_number");

-- CreateIndex
CREATE INDEX "notifications_seller_profile_id_read_at_created_at_idx" ON "notifications"("seller_profile_id", "read_at", "created_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "notifications_seller_profile_id_dedupe_key_key" ON "notifications"("seller_profile_id", "dedupe_key");

-- CreateIndex
CREATE UNIQUE INDEX "subscriptions_seller_profile_id_key" ON "subscriptions"("seller_profile_id");

-- CreateIndex
CREATE UNIQUE INDEX "subscriptions_external_subscription_id_key" ON "subscriptions"("external_subscription_id");

-- CreateIndex
CREATE INDEX "subscriptions_status_trial_ends_at_idx" ON "subscriptions"("status", "trial_ends_at");

-- CreateIndex
CREATE UNIQUE INDEX "billing_webhook_events_provider_event_id_key" ON "billing_webhook_events"("provider_event_id");

-- CreateIndex
CREATE INDEX "billing_webhook_events_event_type_processed_at_idx" ON "billing_webhook_events"("event_type", "processed_at");

-- CreateIndex
CREATE INDEX "audit_logs_seller_profile_id_created_at_idx" ON "audit_logs"("seller_profile_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "audit_logs_user_id_created_at_idx" ON "audit_logs"("user_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "audit_logs_entity_type_entity_id_idx" ON "audit_logs"("entity_type", "entity_id");

-- CreateIndex
CREATE UNIQUE INDEX "oauth_states_token_hash_key" ON "oauth_states"("token_hash");

-- CreateIndex
CREATE INDEX "oauth_states_provider_expires_at_idx" ON "oauth_states"("provider", "expires_at");

-- AddForeignKey
ALTER TABLE "marketplace_connections" ADD CONSTRAINT "marketplace_connections_seller_profile_id_fkey" FOREIGN KEY ("seller_profile_id") REFERENCES "seller_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "marketplace_connections" ADD CONSTRAINT "marketplace_connections_marketplace_id_fkey" FOREIGN KEY ("marketplace_id") REFERENCES "marketplaces"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "marketplace_credentials" ADD CONSTRAINT "marketplace_credentials_connection_id_fkey" FOREIGN KEY ("connection_id") REFERENCES "marketplace_connections"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sync_states" ADD CONSTRAINT "sync_states_connection_id_fkey" FOREIGN KEY ("connection_id") REFERENCES "marketplace_connections"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sync_jobs" ADD CONSTRAINT "sync_jobs_connection_id_fkey" FOREIGN KEY ("connection_id") REFERENCES "marketplace_connections"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "products" ADD CONSTRAINT "products_seller_profile_id_fkey" FOREIGN KEY ("seller_profile_id") REFERENCES "seller_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "marketplace_products" ADD CONSTRAINT "marketplace_products_seller_profile_id_fkey" FOREIGN KEY ("seller_profile_id") REFERENCES "seller_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "marketplace_products" ADD CONSTRAINT "marketplace_products_marketplace_id_fkey" FOREIGN KEY ("marketplace_id") REFERENCES "marketplaces"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "marketplace_products" ADD CONSTRAINT "marketplace_products_connection_id_fkey" FOREIGN KEY ("connection_id") REFERENCES "marketplace_connections"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "marketplace_products" ADD CONSTRAINT "marketplace_products_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_costs" ADD CONSTRAINT "product_costs_seller_profile_id_fkey" FOREIGN KEY ("seller_profile_id") REFERENCES "seller_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_costs" ADD CONSTRAINT "product_costs_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_costs" ADD CONSTRAINT "product_costs_marketplace_id_fkey" FOREIGN KEY ("marketplace_id") REFERENCES "marketplaces"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_seller_profile_id_fkey" FOREIGN KEY ("seller_profile_id") REFERENCES "seller_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_marketplace_id_fkey" FOREIGN KEY ("marketplace_id") REFERENCES "marketplaces"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_connection_id_fkey" FOREIGN KEY ("connection_id") REFERENCES "marketplace_connections"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "returns" ADD CONSTRAINT "returns_seller_profile_id_fkey" FOREIGN KEY ("seller_profile_id") REFERENCES "seller_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "returns" ADD CONSTRAINT "returns_marketplace_id_fkey" FOREIGN KEY ("marketplace_id") REFERENCES "marketplaces"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "returns" ADD CONSTRAINT "returns_connection_id_fkey" FOREIGN KEY ("connection_id") REFERENCES "marketplace_connections"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "returns" ADD CONSTRAINT "returns_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "returns" ADD CONSTRAINT "returns_order_item_id_fkey" FOREIGN KEY ("order_item_id") REFERENCES "order_items"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "settlements" ADD CONSTRAINT "settlements_seller_profile_id_fkey" FOREIGN KEY ("seller_profile_id") REFERENCES "seller_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "settlements" ADD CONSTRAINT "settlements_marketplace_id_fkey" FOREIGN KEY ("marketplace_id") REFERENCES "marketplaces"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "settlements" ADD CONSTRAINT "settlements_connection_id_fkey" FOREIGN KEY ("connection_id") REFERENCES "marketplace_connections"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "settlement_lines" ADD CONSTRAINT "settlement_lines_settlement_id_fkey" FOREIGN KEY ("settlement_id") REFERENCES "settlements"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "settlement_lines" ADD CONSTRAINT "settlement_lines_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import_jobs" ADD CONSTRAINT "import_jobs_seller_profile_id_fkey" FOREIGN KEY ("seller_profile_id") REFERENCES "seller_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import_jobs" ADD CONSTRAINT "import_jobs_marketplace_id_fkey" FOREIGN KEY ("marketplace_id") REFERENCES "marketplaces"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import_row_errors" ADD CONSTRAINT "import_row_errors_import_job_id_fkey" FOREIGN KEY ("import_job_id") REFERENCES "import_jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_seller_profile_id_fkey" FOREIGN KEY ("seller_profile_id") REFERENCES "seller_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_seller_profile_id_fkey" FOREIGN KEY ("seller_profile_id") REFERENCES "seller_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_seller_profile_id_fkey" FOREIGN KEY ("seller_profile_id") REFERENCES "seller_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "oauth_states" ADD CONSTRAINT "oauth_states_seller_profile_id_fkey" FOREIGN KEY ("seller_profile_id") REFERENCES "seller_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- India-first workspace defaults.
ALTER TABLE "seller_profiles"
ADD COLUMN "timezone" TEXT NOT NULL DEFAULT 'Asia/Kolkata',
ADD COLUMN "currency" VARCHAR(3) NOT NULL DEFAULT 'INR';

-- Seed the stable marketplace catalog used by API and imports.
INSERT INTO "marketplaces" ("id", "code", "display_name", "capabilities", "api_enabled")
VALUES
  ('00000000-0000-4000-8000-000000000001', 'AMAZON', 'Amazon India', ARRAY['ORDERS','RETURNS','SETTLEMENTS','PRODUCTS','INVENTORY']::"MarketplaceCapability"[], true),
  ('00000000-0000-4000-8000-000000000002', 'FLIPKART', 'Flipkart', ARRAY['ORDERS','RETURNS','SETTLEMENTS','PRODUCTS']::"MarketplaceCapability"[], false),
  ('00000000-0000-4000-8000-000000000003', 'MEESHO', 'Meesho report import', ARRAY['ORDERS','RETURNS','SETTLEMENTS','PRODUCTS']::"MarketplaceCapability"[], false),
  ('00000000-0000-4000-8000-000000000004', 'CSV', 'Generic CSV', ARRAY['ORDERS','RETURNS','SETTLEMENTS','PRODUCTS']::"MarketplaceCapability"[], false)
ON CONFLICT ("code") DO NOTHING;
