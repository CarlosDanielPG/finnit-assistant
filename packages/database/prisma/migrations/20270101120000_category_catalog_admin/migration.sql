-- Admins manage the global category catalog from the web panel.
-- "retiredAt": no picker or suggestion offers the category any more; what
-- already uses it keeps it. "catalogEditedAt": an admin changed the row, so
-- the sync with default-categories.ts on every API start leaves it alone.
-- Both start empty: nothing changes until an admin edits something.
-- Rollback: ../../../scripts/rollbacks/20270101120000_category_catalog_admin.sql
BEGIN;

ALTER TABLE "Category" ADD COLUMN "retiredAt" TIMESTAMP(3);
ALTER TABLE "Category" ADD COLUMN "catalogEditedAt" TIMESTAMP(3);

-- Only the shared catalog has these; a user's own category is deleted instead.
ALTER TABLE "Category" ADD CONSTRAINT "Category_catalog_only_check"
  CHECK ("userId" IS NULL OR ("retiredAt" IS NULL AND "catalogEditedAt" IS NULL));

COMMIT;
