ALTER TABLE "donation_funds"
  ADD COLUMN "description" TEXT,
  ADD COLUMN "target_amount" DECIMAL(18,2),
  ADD COLUMN "start_date" DATE,
  ADD COLUMN "end_date" DATE;
