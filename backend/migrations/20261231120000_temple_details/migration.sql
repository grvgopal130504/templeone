CREATE TYPE "TempleCategory" AS ENUM ('SHIVA', 'VISHNU', 'AMMAN', 'MURUGAN', 'VINAYAGAR', 'VILLAGE', 'OTHER');

ALTER TABLE "temples"
  ADD COLUMN "category" "TempleCategory" NOT NULL DEFAULT 'OTHER',
  ADD COLUMN "main_deity" TEXT,
  ADD COLUMN "hrce_number" TEXT,
  ADD COLUMN "established_year" INTEGER,
  ADD COLUMN "contact_person" TEXT,
  ADD COLUMN "darshan_hours" TEXT;
