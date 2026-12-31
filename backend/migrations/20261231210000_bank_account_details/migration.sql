ALTER TABLE "temple_bank_accounts"
  ADD COLUMN "account_type" TEXT NOT NULL DEFAULT 'SAVINGS',
  ADD COLUMN "signatories" TEXT,
  ADD COLUMN "opened_on" DATE,
  ADD COLUMN "upi_id" TEXT;
