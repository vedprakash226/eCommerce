-- PostgreSQL truncates identifiers to 63 bytes. Give this application invariant
-- a stable explicit name so Prisma migration drift checks remain clean.
ALTER INDEX "import_jobs_seller_profile_id_marketplace_id_data_type_file_has"
RENAME TO "import_jobs_import_identity_key";
