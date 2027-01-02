-- The dates of a credit card's billing period can be changed: only that
-- period's ("CardPeriodDates") or that one and the following's, which gives
-- the card new days and keeps the old ones for the periods before
-- ("CardPastTerms"). Both start empty: without rows every period is worked
-- out from CreditCardTerms as before. Ids are deterministic
-- (<accountId>#<YYYY-MM>), the same on the API and on the devices. Synced
-- like the other child tables (owner through the account).
-- Rollback: ../../../scripts/rollbacks/20270101090000_card_period_dates.sql
BEGIN;

CREATE TABLE "CardPeriodDates" (
  "id" TEXT NOT NULL,
  "accountId" TEXT NOT NULL,
  "month" VARCHAR(7) NOT NULL,
  "statementDate" DATE NOT NULL,
  "paymentDueDate" DATE NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "version" INTEGER NOT NULL DEFAULT 1,
  "syncTxid" BIGINT NOT NULL DEFAULT (pg_current_xact_id()::text::bigint),
  "clientUpdatedAt" TIMESTAMP(3),
  CONSTRAINT "CardPeriodDates_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CardPeriodDates_month_check" CHECK ("month" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  CONSTRAINT "CardPeriodDates_dates_check" CHECK ("paymentDueDate" > "statementDate")
);

CREATE UNIQUE INDEX "CardPeriodDates_accountId_month_key" ON "CardPeriodDates" ("accountId", "month");
CREATE INDEX "CardPeriodDates_syncTxid_idx" ON "CardPeriodDates" ("syncTxid");

ALTER TABLE "CardPeriodDates" ADD CONSTRAINT "CardPeriodDates_accountId_fkey"
  FOREIGN KEY ("accountId") REFERENCES "CreditCardTerms"("accountId") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TRIGGER "CardPeriodDates_sync_bump" BEFORE UPDATE ON "CardPeriodDates"
  FOR EACH ROW EXECUTE FUNCTION finnit_sync_bump();

CREATE OR REPLACE FUNCTION finnit_sync_tombstone_cardperioddates() RETURNS trigger AS $$
DECLARE owner TEXT;
BEGIN
  owner := (SELECT a."userId" FROM "Account" a WHERE a."id" = OLD."accountId");
  -- The account went first (a cascade): its own record covers this row.
  IF owner IS NULL THEN RETURN OLD; END IF;
  INSERT INTO "SyncTombstone" ("userId", "entity", "rowId", "version")
    VALUES (owner, 'CardPeriodDates', OLD."id", OLD."version");
  RETURN OLD;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "CardPeriodDates_sync_tombstone" AFTER DELETE ON "CardPeriodDates"
  FOR EACH ROW EXECUTE FUNCTION finnit_sync_tombstone_cardperioddates();

CREATE TABLE "CardPastTerms" (
  "id" TEXT NOT NULL,
  "accountId" TEXT NOT NULL,
  "untilMonth" VARCHAR(7) NOT NULL,
  "statementDay" SMALLINT NOT NULL,
  "paymentDueDay" SMALLINT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "version" INTEGER NOT NULL DEFAULT 1,
  "syncTxid" BIGINT NOT NULL DEFAULT (pg_current_xact_id()::text::bigint),
  "clientUpdatedAt" TIMESTAMP(3),
  CONSTRAINT "CardPastTerms_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CardPastTerms_untilMonth_check" CHECK ("untilMonth" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  CONSTRAINT "CardPastTerms_days_check" CHECK ("statementDay" BETWEEN 1 AND 31 AND "paymentDueDay" BETWEEN 1 AND 31)
);

CREATE UNIQUE INDEX "CardPastTerms_accountId_untilMonth_key" ON "CardPastTerms" ("accountId", "untilMonth");
CREATE INDEX "CardPastTerms_syncTxid_idx" ON "CardPastTerms" ("syncTxid");

ALTER TABLE "CardPastTerms" ADD CONSTRAINT "CardPastTerms_accountId_fkey"
  FOREIGN KEY ("accountId") REFERENCES "CreditCardTerms"("accountId") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TRIGGER "CardPastTerms_sync_bump" BEFORE UPDATE ON "CardPastTerms"
  FOR EACH ROW EXECUTE FUNCTION finnit_sync_bump();

CREATE OR REPLACE FUNCTION finnit_sync_tombstone_cardpastterms() RETURNS trigger AS $$
DECLARE owner TEXT;
BEGIN
  owner := (SELECT a."userId" FROM "Account" a WHERE a."id" = OLD."accountId");
  -- The account went first (a cascade): its own record covers this row.
  IF owner IS NULL THEN RETURN OLD; END IF;
  INSERT INTO "SyncTombstone" ("userId", "entity", "rowId", "version")
    VALUES (owner, 'CardPastTerms', OLD."id", OLD."version");
  RETURN OLD;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "CardPastTerms_sync_tombstone" AFTER DELETE ON "CardPastTerms"
  FOR EACH ROW EXECUTE FUNCTION finnit_sync_tombstone_cardpastterms();

COMMIT;
