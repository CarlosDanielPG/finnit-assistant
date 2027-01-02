-- Rollback of 20270101120000_category_catalog_admin.
-- Retired categories are offered again, and the next API start puts the
-- names, icons, order and parents of default-categories.ts back over what
-- admins edited. Categories admins created stay (movements may use them).
-- Usage: psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/rollbacks/20270101120000_category_catalog_admin.sql
BEGIN;

ALTER TABLE "Category" DROP CONSTRAINT IF EXISTS "Category_catalog_only_check";
ALTER TABLE "Category" DROP COLUMN IF EXISTS "retiredAt";
ALTER TABLE "Category" DROP COLUMN IF EXISTS "catalogEditedAt";

DELETE FROM "_prisma_migrations" WHERE "migration_name" = '20270101120000_category_catalog_admin';
COMMIT;
