ALTER TABLE "expenses"
  ADD COLUMN "due_date" DATE,
  ADD COLUMN "priority" TEXT NOT NULL DEFAULT 'NORMAL',
  ADD COLUMN "requested_by" TEXT,
  ADD COLUMN "remarks" TEXT;
