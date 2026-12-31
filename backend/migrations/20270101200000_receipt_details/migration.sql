ALTER TABLE "receipts"
  ADD COLUMN "payer_phone" TEXT,
  ADD COLUMN "in_name_of" TEXT,
  ADD COLUMN "remarks" TEXT;

ALTER TABLE "donations" ADD COLUMN "donor_pan" TEXT;
