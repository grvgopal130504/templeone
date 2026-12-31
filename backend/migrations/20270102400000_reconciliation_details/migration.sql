ALTER TABLE "bank_reconciliations"
  ADD COLUMN "statement_ref" TEXT,
  ADD COLUMN "remarks" TEXT,
  ADD COLUMN "not_credited" DECIMAL(18,2),
  ADD COLUMN "not_presented" DECIMAL(18,2);
