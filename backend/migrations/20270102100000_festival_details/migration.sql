ALTER TABLE "festivals"
  ADD COLUMN "venue" TEXT,
  ADD COLUMN "coordinator_name" TEXT,
  ADD COLUMN "coordinator_phone" TEXT,
  ADD COLUMN "expected_devotees" INTEGER,
  ADD COLUMN "permission_number" TEXT;

ALTER TABLE "sponsors" ADD COLUMN "item" TEXT;
ALTER TABLE "volunteers" ADD COLUMN "shift" TEXT;
ALTER TABLE "events" ADD COLUMN "in_charge" TEXT;
