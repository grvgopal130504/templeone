-- AlterTable
ALTER TABLE "expenses" ADD COLUMN     "festival_id" UUID;

-- AlterTable
ALTER TABLE "receipts" ADD COLUMN     "festival_id" UUID,
ADD COLUMN     "sponsor_id" UUID;

-- CreateTable
CREATE TABLE "festivals" (
    "id" UUID NOT NULL,
    "temple_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "name" TEXT NOT NULL,
    "name_ta" TEXT,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "notes" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PLANNED',
    "settled_by" UUID,
    "settled_at" TIMESTAMPTZ(3),

    CONSTRAINT "festivals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "festival_budget_lines" (
    "id" UUID NOT NULL,
    "temple_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "festival_id" UUID NOT NULL,
    "category_id" UUID NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,

    CONSTRAINT "festival_budget_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sponsors" (
    "id" UUID NOT NULL,
    "temple_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "festival_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "pledged" DECIMAL(18,2) NOT NULL,
    "notes" TEXT,

    CONSTRAINT "sponsors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "volunteers" (
    "id" UUID NOT NULL,
    "temple_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "festival_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "duty" TEXT NOT NULL,

    CONSTRAINT "volunteers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "events" (
    "id" UUID NOT NULL,
    "temple_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "festival_id" UUID,
    "name" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "start_time" TEXT,
    "venue" TEXT,
    "notes" TEXT,

    CONSTRAINT "events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "festivals_temple_id_start_date_idx" ON "festivals"("temple_id", "start_date");

-- CreateIndex
CREATE UNIQUE INDEX "festivals_id_temple_id_key" ON "festivals"("id", "temple_id");

-- CreateIndex
CREATE UNIQUE INDEX "festival_budget_lines_festival_id_category_id_key" ON "festival_budget_lines"("festival_id", "category_id");

-- CreateIndex
CREATE UNIQUE INDEX "sponsors_id_temple_id_key" ON "sponsors"("id", "temple_id");

-- CreateIndex
CREATE INDEX "events_temple_id_date_idx" ON "events"("temple_id", "date");

-- AddForeignKey
ALTER TABLE "festival_budget_lines" ADD CONSTRAINT "festival_budget_lines_festival_id_temple_id_fkey" FOREIGN KEY ("festival_id", "temple_id") REFERENCES "festivals"("id", "temple_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sponsors" ADD CONSTRAINT "sponsors_festival_id_temple_id_fkey" FOREIGN KEY ("festival_id", "temple_id") REFERENCES "festivals"("id", "temple_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "volunteers" ADD CONSTRAINT "volunteers_festival_id_temple_id_fkey" FOREIGN KEY ("festival_id", "temple_id") REFERENCES "festivals"("id", "temple_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "events" ADD CONSTRAINT "events_festival_id_temple_id_fkey" FOREIGN KEY ("festival_id", "temple_id") REFERENCES "festivals"("id", "temple_id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Added by hand. Receipts are already immutable, including these new columns.
ALTER TABLE "receipts" ADD CONSTRAINT "receipts_festival_fkey" FOREIGN KEY ("festival_id") REFERENCES "festivals"("id");
ALTER TABLE "receipts" ADD CONSTRAINT "receipts_sponsor_fkey" FOREIGN KEY ("sponsor_id") REFERENCES "sponsors"("id");
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_festival_fkey" FOREIGN KEY ("festival_id") REFERENCES "festivals"("id");

-- An approved expense cannot be moved to another festival either.
CREATE OR REPLACE FUNCTION expenses_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'Expenses are cancelled, not deleted'; END IF;
  IF OLD.journal_entry_id IS NOT NULL AND
    (NEW.amount, NEW.date, NEW.category_id, NEW.vendor_id, NEW.payee_name, NEW.description, NEW.bill_number, NEW.approved_by, NEW.journal_entry_id, NEW.festival_id)
    IS DISTINCT FROM
    (OLD.amount, OLD.date, OLD.category_id, OLD.vendor_id, OLD.payee_name, OLD.description, OLD.bill_number, OLD.approved_by, OLD.journal_entry_id, OLD.festival_id)
  THEN RAISE EXCEPTION 'An approved expense cannot be edited'; END IF;
  RETURN NEW;
END $$;
