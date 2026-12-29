-- DropForeignKey
ALTER TABLE "expenses" DROP CONSTRAINT "expenses_festival_fkey";

-- DropForeignKey
ALTER TABLE "receipts" DROP CONSTRAINT "receipts_festival_fkey";

-- DropForeignKey
ALTER TABLE "receipts" DROP CONSTRAINT "receipts_sponsor_fkey";

-- CreateTable
CREATE TABLE "vouchers" (
    "id" UUID NOT NULL,
    "temple_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "voucher_no" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "narration" TEXT NOT NULL,
    "lines" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "created_by" UUID NOT NULL,
    "approved_by" UUID,
    "journal_entry_id" UUID,
    "reason" TEXT,

    CONSTRAINT "vouchers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bank_transactions" (
    "id" UUID NOT NULL,
    "temple_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "line_id" UUID NOT NULL,
    "cleared_on" DATE NOT NULL,
    "created_by" UUID NOT NULL,

    CONSTRAINT "bank_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bank_reconciliations" (
    "id" UUID NOT NULL,
    "temple_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "bank_account_id" UUID NOT NULL,
    "statement_date" DATE NOT NULL,
    "statement_balance" DECIMAL(18,2) NOT NULL,
    "book_balance" DECIMAL(18,2) NOT NULL,
    "created_by" UUID NOT NULL,

    CONSTRAINT "bank_reconciliations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cash_transactions" (
    "id" UUID NOT NULL,
    "temple_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "date" DATE NOT NULL,
    "counted" DECIMAL(18,2) NOT NULL,
    "book_balance" DECIMAL(18,2) NOT NULL,
    "note" TEXT,
    "created_by" UUID NOT NULL,

    CONSTRAINT "cash_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "vouchers_journal_entry_id_key" ON "vouchers"("journal_entry_id");

-- CreateIndex
CREATE INDEX "vouchers_temple_id_status_date_idx" ON "vouchers"("temple_id", "status", "date");

-- CreateIndex
CREATE UNIQUE INDEX "vouchers_temple_id_voucher_no_key" ON "vouchers"("temple_id", "voucher_no");

-- CreateIndex
CREATE UNIQUE INDEX "bank_transactions_line_id_key" ON "bank_transactions"("line_id");

-- CreateIndex
CREATE INDEX "bank_reconciliations_temple_id_bank_account_id_statement_da_idx" ON "bank_reconciliations"("temple_id", "bank_account_id", "statement_date");

-- CreateIndex
CREATE INDEX "cash_transactions_temple_id_date_idx" ON "cash_transactions"("temple_id", "date");


-- Added by hand.
ALTER TABLE "vouchers" ADD CONSTRAINT "vouchers_approver" CHECK ("approved_by" IS NULL OR "approved_by" <> "created_by");
CREATE UNIQUE INDEX "vouchers_one_opening" ON "vouchers" ("temple_id") WHERE "type" = 'OPENING' AND "status" IN ('DRAFT', 'POSTED');

CREATE FUNCTION vouchers_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'Vouchers are cancelled or reversed, not deleted'; END IF;
  IF OLD.journal_entry_id IS NOT NULL AND
    (NEW.type, NEW.date, NEW.narration, NEW.lines, NEW.created_by, NEW.approved_by, NEW.journal_entry_id)
    IS DISTINCT FROM (OLD.type, OLD.date, OLD.narration, OLD.lines, OLD.created_by, OLD.approved_by, OLD.journal_entry_id)
  THEN RAISE EXCEPTION 'A posted voucher cannot be edited'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "vouchers_guard" BEFORE UPDATE OR DELETE ON "vouchers" FOR EACH ROW EXECUTE FUNCTION vouchers_guard();
