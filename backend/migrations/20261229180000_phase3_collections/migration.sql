-- AlterTable
ALTER TABLE "temples" ADD COLUMN     "denominations" JSONB,
ADD COLUMN     "hundi_min_witnesses" INTEGER NOT NULL DEFAULT 2,
ADD COLUMN     "logo_file" TEXT;

-- CreateTable
CREATE TABLE "financial_years" (
    "id" UUID NOT NULL,
    "temple_id" UUID NOT NULL,
    "label" TEXT NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "financial_years_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "accounts" (
    "id" UUID NOT NULL,
    "temple_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "name_ta" TEXT,
    "type" TEXT NOT NULL,
    "system_key" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "journal_entries" (
    "id" UUID NOT NULL,
    "temple_id" UUID NOT NULL,
    "financial_year_id" UUID NOT NULL,
    "entry_no" INTEGER NOT NULL,
    "date" DATE NOT NULL,
    "type" TEXT NOT NULL,
    "narration" TEXT NOT NULL,
    "source_type" TEXT NOT NULL,
    "source_id" UUID NOT NULL,
    "reversal_of_id" UUID,
    "created_by" UUID NOT NULL,
    "approved_by" UUID,
    "posted_by" UUID NOT NULL,
    "posted_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "posted_tx" BIGINT NOT NULL DEFAULT txid_current(),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "journal_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "journal_entry_lines" (
    "id" UUID NOT NULL,
    "temple_id" UUID NOT NULL,
    "entry_id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "fund_id" UUID,
    "debit" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "credit" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "journal_entry_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "receipts" (
    "id" UUID NOT NULL,
    "temple_id" UUID NOT NULL,
    "financial_year_id" UUID NOT NULL,
    "series" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "receipt_no" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "member_id" UUID,
    "payer_name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "method" TEXT NOT NULL,
    "reference" TEXT,
    "bank_account_id" UUID,
    "collected_by" UUID NOT NULL,
    "journal_entry_id" UUID NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ISSUED',
    "cancel_reason" TEXT,
    "cancelled_by" UUID,
    "cancelled_at" TIMESTAMPTZ(3),
    "idempotency_key" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "receipts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subscriptions" (
    "id" UUID NOT NULL,
    "temple_id" UUID NOT NULL,
    "member_id" UUID,
    "family_id" UUID,
    "kind" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sandha_collections" (
    "id" UUID NOT NULL,
    "temple_id" UUID NOT NULL,
    "receipt_id" UUID NOT NULL,
    "subscription_id" UUID,
    "member_id" UUID,
    "family_id" UUID,
    "kind" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "sandha_collections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "donation_funds" (
    "id" UUID NOT NULL,
    "temple_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "name_ta" TEXT,
    "kind" TEXT NOT NULL,
    "is_restricted" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "donation_funds_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "donations" (
    "id" UUID NOT NULL,
    "temple_id" UUID NOT NULL,
    "receipt_id" UUID NOT NULL,
    "fund_id" UUID NOT NULL,
    "anonymous" BOOLEAN NOT NULL DEFAULT false,
    "donor_phone" TEXT,
    "donor_address" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "donations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hundi_boxes" (
    "id" UUID NOT NULL,
    "temple_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "location" TEXT NOT NULL,
    "seal_number" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "hundi_boxes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hundi_seals" (
    "temple_id" UUID NOT NULL,
    "seal_number" TEXT NOT NULL,
    "box_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "hundi_seals_pkey" PRIMARY KEY ("temple_id","seal_number")
);

-- CreateTable
CREATE TABLE "hundi_collections" (
    "id" UUID NOT NULL,
    "temple_id" UUID NOT NULL,
    "box_id" UUID NOT NULL,
    "ref_no" TEXT NOT NULL,
    "opened_at" TIMESTAMPTZ(3) NOT NULL,
    "business_date" DATE NOT NULL,
    "seal_found" TEXT NOT NULL,
    "seal_mismatch" BOOLEAN NOT NULL,
    "mismatch_note" TEXT,
    "new_seal_number" TEXT NOT NULL,
    "key_holders" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "attempt" INTEGER NOT NULL DEFAULT 1,
    "cash_total" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "created_by" UUID NOT NULL,
    "counted_by" UUID,
    "verified_by" UUID,
    "verified_at" TIMESTAMPTZ(3),
    "posted_by" UUID,
    "journal_entry_id" UUID,
    "bank_account_id" UUID,
    "deposited_amount" DECIMAL(18,2),
    "deposit_date" DATE,
    "slip_number" TEXT,
    "difference_reason" TEXT,
    "deposited_by" UUID,
    "difference_approved_by" UUID,
    "deposit_entry_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "hundi_collections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hundi_witnesses" (
    "id" UUID NOT NULL,
    "temple_id" UUID NOT NULL,
    "collection_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "hundi_witnesses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hundi_count_lines" (
    "id" UUID NOT NULL,
    "temple_id" UUID NOT NULL,
    "collection_id" UUID NOT NULL,
    "attempt" INTEGER NOT NULL,
    "kind" TEXT NOT NULL,
    "denomination" INTEGER NOT NULL,
    "quantity" INTEGER NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "hundi_count_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hundi_attempts" (
    "id" UUID NOT NULL,
    "temple_id" UUID NOT NULL,
    "collection_id" UUID NOT NULL,
    "attempt" INTEGER NOT NULL,
    "total" DECIMAL(18,2) NOT NULL,
    "counted_by" UUID NOT NULL,
    "rejected_by" UUID NOT NULL,
    "reason" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "hundi_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hundi_exceptions" (
    "id" UUID NOT NULL,
    "temple_id" UUID NOT NULL,
    "collection_id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "hundi_exceptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hundi_valuables" (
    "id" UUID NOT NULL,
    "temple_id" UUID NOT NULL,
    "collection_id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "weight_grams" DECIMAL(12,3),
    "custody" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "hundi_valuables_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hundi_digital" (
    "id" UUID NOT NULL,
    "temple_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "bank_account_id" UUID NOT NULL,
    "reference" TEXT NOT NULL,
    "journal_entry_id" UUID NOT NULL,
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "hundi_digital_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attachments" (
    "id" UUID NOT NULL,
    "temple_id" UUID NOT NULL,
    "entity" TEXT NOT NULL,
    "record_id" UUID NOT NULL,
    "file_name" TEXT NOT NULL,
    "original_name" TEXT NOT NULL,
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "attachments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "financial_years_temple_id_label_key" ON "financial_years"("temple_id", "label");

-- CreateIndex
CREATE UNIQUE INDEX "accounts_temple_id_system_key_key" ON "accounts"("temple_id", "system_key");

-- CreateIndex
CREATE UNIQUE INDEX "accounts_temple_id_code_key" ON "accounts"("temple_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "accounts_id_temple_id_key" ON "accounts"("id", "temple_id");

-- CreateIndex
CREATE UNIQUE INDEX "journal_entries_reversal_of_id_key" ON "journal_entries"("reversal_of_id");

-- CreateIndex
CREATE INDEX "journal_entries_temple_id_date_idx" ON "journal_entries"("temple_id", "date");

-- CreateIndex
CREATE INDEX "journal_entries_source_type_source_id_idx" ON "journal_entries"("source_type", "source_id");

-- CreateIndex
CREATE UNIQUE INDEX "journal_entries_temple_id_financial_year_id_entry_no_key" ON "journal_entries"("temple_id", "financial_year_id", "entry_no");

-- CreateIndex
CREATE UNIQUE INDEX "journal_entries_id_temple_id_key" ON "journal_entries"("id", "temple_id");

-- CreateIndex
CREATE INDEX "journal_entry_lines_entry_id_idx" ON "journal_entry_lines"("entry_id");

-- CreateIndex
CREATE INDEX "journal_entry_lines_account_id_idx" ON "journal_entry_lines"("account_id");

-- CreateIndex
CREATE UNIQUE INDEX "receipts_receipt_no_key" ON "receipts"("receipt_no");

-- CreateIndex
CREATE UNIQUE INDEX "receipts_journal_entry_id_key" ON "receipts"("journal_entry_id");

-- CreateIndex
CREATE INDEX "receipts_temple_id_date_idx" ON "receipts"("temple_id", "date");

-- CreateIndex
CREATE INDEX "receipts_member_id_idx" ON "receipts"("member_id");

-- CreateIndex
CREATE UNIQUE INDEX "receipts_temple_id_financial_year_id_series_number_key" ON "receipts"("temple_id", "financial_year_id", "series", "number");

-- CreateIndex
CREATE UNIQUE INDEX "receipts_temple_id_idempotency_key_key" ON "receipts"("temple_id", "idempotency_key");

-- CreateIndex
CREATE INDEX "subscriptions_temple_id_idx" ON "subscriptions"("temple_id");

-- CreateIndex
CREATE UNIQUE INDEX "sandha_collections_receipt_id_key" ON "sandha_collections"("receipt_id");

-- CreateIndex
CREATE INDEX "sandha_collections_temple_id_idx" ON "sandha_collections"("temple_id");

-- CreateIndex
CREATE INDEX "sandha_collections_subscription_id_idx" ON "sandha_collections"("subscription_id");

-- CreateIndex
CREATE UNIQUE INDEX "donation_funds_temple_id_name_key" ON "donation_funds"("temple_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "donations_receipt_id_key" ON "donations"("receipt_id");

-- CreateIndex
CREATE INDEX "donations_temple_id_idx" ON "donations"("temple_id");

-- CreateIndex
CREATE UNIQUE INDEX "hundi_boxes_temple_id_code_key" ON "hundi_boxes"("temple_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "hundi_collections_ref_no_key" ON "hundi_collections"("ref_no");

-- CreateIndex
CREATE INDEX "hundi_collections_temple_id_business_date_idx" ON "hundi_collections"("temple_id", "business_date");

-- CreateIndex
CREATE INDEX "hundi_collections_box_id_idx" ON "hundi_collections"("box_id");

-- CreateIndex
CREATE INDEX "hundi_witnesses_collection_id_idx" ON "hundi_witnesses"("collection_id");

-- CreateIndex
CREATE UNIQUE INDEX "hundi_count_lines_collection_id_attempt_kind_denomination_key" ON "hundi_count_lines"("collection_id", "attempt", "kind", "denomination");

-- CreateIndex
CREATE UNIQUE INDEX "hundi_attempts_collection_id_attempt_key" ON "hundi_attempts"("collection_id", "attempt");

-- CreateIndex
CREATE INDEX "hundi_exceptions_collection_id_idx" ON "hundi_exceptions"("collection_id");

-- CreateIndex
CREATE INDEX "hundi_valuables_temple_id_idx" ON "hundi_valuables"("temple_id");

-- CreateIndex
CREATE UNIQUE INDEX "hundi_digital_journal_entry_id_key" ON "hundi_digital"("journal_entry_id");

-- CreateIndex
CREATE UNIQUE INDEX "hundi_digital_temple_id_reference_key" ON "hundi_digital"("temple_id", "reference");

-- CreateIndex
CREATE INDEX "attachments_temple_id_entity_record_id_idx" ON "attachments"("temple_id", "entity", "record_id");

-- AddForeignKey
ALTER TABLE "financial_years" ADD CONSTRAINT "financial_years_temple_id_fkey" FOREIGN KEY ("temple_id") REFERENCES "temples"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_temple_id_fkey" FOREIGN KEY ("temple_id") REFERENCES "temples"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "journal_entry_lines" ADD CONSTRAINT "journal_entry_lines_entry_id_temple_id_fkey" FOREIGN KEY ("entry_id", "temple_id") REFERENCES "journal_entries"("id", "temple_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "journal_entry_lines" ADD CONSTRAINT "journal_entry_lines_account_id_temple_id_fkey" FOREIGN KEY ("account_id", "temple_id") REFERENCES "accounts"("id", "temple_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "receipts" ADD CONSTRAINT "receipts_temple_id_fkey" FOREIGN KEY ("temple_id") REFERENCES "temples"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_temple_id_fkey" FOREIGN KEY ("temple_id") REFERENCES "temples"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sandha_collections" ADD CONSTRAINT "sandha_collections_receipt_id_fkey" FOREIGN KEY ("receipt_id") REFERENCES "receipts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sandha_collections" ADD CONSTRAINT "sandha_collections_subscription_id_fkey" FOREIGN KEY ("subscription_id") REFERENCES "subscriptions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "donation_funds" ADD CONSTRAINT "donation_funds_temple_id_fkey" FOREIGN KEY ("temple_id") REFERENCES "temples"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "donations" ADD CONSTRAINT "donations_receipt_id_fkey" FOREIGN KEY ("receipt_id") REFERENCES "receipts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "donations" ADD CONSTRAINT "donations_fund_id_fkey" FOREIGN KEY ("fund_id") REFERENCES "donation_funds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hundi_boxes" ADD CONSTRAINT "hundi_boxes_temple_id_fkey" FOREIGN KEY ("temple_id") REFERENCES "temples"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hundi_collections" ADD CONSTRAINT "hundi_collections_box_id_fkey" FOREIGN KEY ("box_id") REFERENCES "hundi_boxes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hundi_witnesses" ADD CONSTRAINT "hundi_witnesses_collection_id_fkey" FOREIGN KEY ("collection_id") REFERENCES "hundi_collections"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hundi_count_lines" ADD CONSTRAINT "hundi_count_lines_collection_id_fkey" FOREIGN KEY ("collection_id") REFERENCES "hundi_collections"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hundi_attempts" ADD CONSTRAINT "hundi_attempts_collection_id_fkey" FOREIGN KEY ("collection_id") REFERENCES "hundi_collections"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hundi_exceptions" ADD CONSTRAINT "hundi_exceptions_collection_id_fkey" FOREIGN KEY ("collection_id") REFERENCES "hundi_collections"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hundi_valuables" ADD CONSTRAINT "hundi_valuables_collection_id_fkey" FOREIGN KEY ("collection_id") REFERENCES "hundi_collections"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ===== Rules the database enforces itself =====
ALTER TABLE "journal_entry_lines" ADD CONSTRAINT "journal_entry_lines_one_side_check"
  CHECK ("debit" >= 0 AND "credit" >= 0 AND (("debit" > 0) <> ("credit" > 0)));
ALTER TABLE "receipts" ADD CONSTRAINT "receipts_amount_check" CHECK ("amount" > 0);
ALTER TABLE "financial_years" ADD CONSTRAINT "financial_years_status_check" CHECK ("status" IN ('OPEN','CLOSED'));

-- One live receipt per payment reference, and one open counting session per box.
CREATE UNIQUE INDEX "receipts_live_reference_key" ON "receipts"("temple_id", "method", "reference")
  WHERE "status" = 'ISSUED' AND "reference" IS NOT NULL;
CREATE UNIQUE INDEX "hundi_collections_open_box_key" ON "hundi_collections"("box_id")
  WHERE "status" IN ('DRAFT','COUNTED','VERIFIED');

CREATE FUNCTION assert_entry_balanced() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE target UUID; d NUMERIC; c NUMERIC;
BEGIN
  IF TG_TABLE_NAME = 'journal_entries' THEN target := NEW.id; ELSE target := NEW.entry_id; END IF;
  SELECT COALESCE(SUM(debit), 0), COALESCE(SUM(credit), 0) INTO d, c FROM journal_entry_lines WHERE entry_id = target;
  IF d <> c OR d = 0 THEN RAISE EXCEPTION 'journal entry % is not balanced (debit %, credit %)', target, d, c; END IF;
  RETURN NULL;
END $$;
-- Checked at commit, once all lines are in.
CREATE CONSTRAINT TRIGGER journal_entry_balanced AFTER INSERT ON "journal_entries"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION assert_entry_balanced();
CREATE CONSTRAINT TRIGGER journal_line_balanced AFTER INSERT ON "journal_entry_lines"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION assert_entry_balanced();

CREATE FUNCTION check_entry_year() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  -- The row lock stops the year being closed while this entry is being posted.
  PERFORM 1 FROM financial_years
    WHERE id = NEW.financial_year_id AND temple_id = NEW.temple_id AND status = 'OPEN'
      AND NEW.date BETWEEN start_date AND end_date
    FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'financial year is closed or does not contain the date'; END IF;
  NEW.posted_tx := txid_current();
  RETURN NEW;
END $$;
CREATE TRIGGER journal_entry_year BEFORE INSERT ON "journal_entries" FOR EACH ROW EXECUTE FUNCTION check_entry_year();

CREATE FUNCTION check_line_same_transaction() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (SELECT posted_tx FROM journal_entries WHERE id = NEW.entry_id) IS DISTINCT FROM txid_current() THEN
    RAISE EXCEPTION 'posted entries cannot receive new lines';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER journal_line_new_only BEFORE INSERT ON "journal_entry_lines" FOR EACH ROW EXECUTE FUNCTION check_line_same_transaction();

CREATE FUNCTION forbid_posted_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% is immutable: post a reversal instead', TG_TABLE_NAME;
END $$;
CREATE TRIGGER journal_entries_immutable BEFORE UPDATE OR DELETE ON "journal_entries" FOR EACH ROW EXECUTE FUNCTION forbid_posted_change();
CREATE TRIGGER journal_lines_immutable BEFORE UPDATE OR DELETE ON "journal_entry_lines" FOR EACH ROW EXECUTE FUNCTION forbid_posted_change();
CREATE TRIGGER receipts_no_delete BEFORE DELETE ON "receipts" FOR EACH ROW EXECUTE FUNCTION forbid_posted_change();

CREATE FUNCTION guard_receipt_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  -- The only permitted change is cancelling an issued receipt.
  IF OLD.status <> 'ISSUED' OR NEW.status <> 'CANCELLED' OR
     (to_jsonb(NEW) - ARRAY['status','cancel_reason','cancelled_by','cancelled_at','updated_at']) IS DISTINCT FROM
     (to_jsonb(OLD) - ARRAY['status','cancel_reason','cancelled_by','cancelled_at','updated_at']) THEN
    RAISE EXCEPTION 'receipts are immutable except for cancellation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER receipts_guard BEFORE UPDATE ON "receipts" FOR EACH ROW EXECUTE FUNCTION guard_receipt_update();
