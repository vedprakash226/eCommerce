ALTER TABLE "import_jobs"
ADD COLUMN "staged_ciphertext" TEXT,
ADD COLUMN "staged_iv" TEXT,
ADD COLUMN "staged_auth_tag" TEXT,
ADD COLUMN "staged_key_version" INTEGER,
ADD COLUMN "locked_at" TIMESTAMP(3),
ADD COLUMN "processing_token" TEXT,
ADD COLUMN "attempts" INTEGER NOT NULL DEFAULT 0;

CREATE INDEX "import_jobs_status_locked_at_idx"
ON "import_jobs"("status", "locked_at");
