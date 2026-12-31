ALTER TABLE "budgets"
  ADD COLUMN "remarks" TEXT,
  ADD COLUMN "resolution_number" TEXT,
  ADD COLUMN "resolution_date" DATE;

ALTER TABLE "budget_lines" ADD COLUMN "note" TEXT;
