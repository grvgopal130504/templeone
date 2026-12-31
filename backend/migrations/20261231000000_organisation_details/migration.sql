CREATE TYPE "OrganisationType" AS ENUM ('TRUST', 'SOCIETY', 'BOARD', 'PRIVATE');

ALTER TABLE "organisations"
  ADD COLUMN "name_ta" TEXT,
  ADD COLUMN "type" "OrganisationType" NOT NULL DEFAULT 'TRUST',
  ADD COLUMN "registration_number" TEXT,
  ADD COLUMN "registration_date" DATE,
  ADD COLUMN "pan" TEXT,
  ADD COLUMN "tax_exemption_number" TEXT,
  ADD COLUMN "contact_person" TEXT,
  ADD COLUMN "phone" TEXT,
  ADD COLUMN "email" TEXT,
  ADD COLUMN "address" TEXT,
  ADD COLUMN "city" TEXT,
  ADD COLUMN "district" TEXT,
  ADD COLUMN "state" TEXT,
  ADD COLUMN "pincode" TEXT;
