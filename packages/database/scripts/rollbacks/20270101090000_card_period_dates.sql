-- Rollback of 20270101090000_card_period_dates: every period goes back to
-- being worked out from the card's current days (CreditCardTerms). The dates
-- changed for one period and the days the card had before are lost;
-- installments already moved to a changed cut-off stay on that day.
-- Usage: psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/rollbacks/20270101090000_card_period_dates.sql
BEGIN;

DROP TABLE IF EXISTS "CardPeriodDates";
DROP TABLE IF EXISTS "CardPastTerms";
DROP FUNCTION IF EXISTS finnit_sync_tombstone_cardperioddates();
DROP FUNCTION IF EXISTS finnit_sync_tombstone_cardpastterms();
DELETE FROM "SyncTombstone" WHERE "entity" IN ('CardPeriodDates', 'CardPastTerms');

DELETE FROM "_prisma_migrations" WHERE "migration_name" = '20270101090000_card_period_dates';
COMMIT;
