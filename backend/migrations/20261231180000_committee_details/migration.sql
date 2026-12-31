ALTER TABLE "committees"
  ADD COLUMN "name_ta" TEXT,
  ADD COLUMN "formed_on" DATE,
  ADD COLUMN "term_ends_on" DATE,
  ADD COLUMN "meeting_frequency" TEXT NOT NULL DEFAULT 'AS_NEEDED',
  ADD COLUMN "resolution_number" TEXT;
