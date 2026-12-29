-- CreateTable
CREATE TABLE "vendors" (
    "id" UUID NOT NULL,
    "temple_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "address" TEXT,
    "gstin" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "vendors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "expense_categories" (
    "id" UUID NOT NULL,
    "temple_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "name" TEXT NOT NULL,
    "name_ta" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "expense_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "expenses" (
    "id" UUID NOT NULL,
    "temple_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "ref_no" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "category_id" UUID NOT NULL,
    "vendor_id" UUID,
    "payee_name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "bill_number" TEXT,
    "amount" DECIMAL(18,2) NOT NULL,
    "paid_amount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "created_by" UUID NOT NULL,
    "edited_by" UUID,
    "submitted_by" UUID,
    "approved_by" UUID,
    "approved_at" TIMESTAMPTZ(3),
    "journal_entry_id" UUID,

    CONSTRAINT "expenses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "expense_approvals" (
    "id" UUID NOT NULL,
    "temple_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "expense_id" UUID NOT NULL,
    "action" TEXT NOT NULL,
    "comment" TEXT,
    "user_id" UUID NOT NULL,

    CONSTRAINT "expense_approvals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payments" (
    "id" UUID NOT NULL,
    "temple_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "expense_id" UUID NOT NULL,
    "voucher_no" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "method" TEXT NOT NULL,
    "reference" TEXT,
    "bank_account_id" UUID,
    "status" TEXT NOT NULL DEFAULT 'PAID',
    "reverse_reason" TEXT,
    "paid_by" UUID NOT NULL,
    "reversed_by" UUID,
    "journal_entry_id" UUID NOT NULL,
    "idempotency_key" UUID NOT NULL,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "budgets" (
    "id" UUID NOT NULL,
    "temple_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "financial_year_id" UUID NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "updated_by" UUID NOT NULL,
    "approved_by" UUID,
    "approved_at" TIMESTAMPTZ(3),

    CONSTRAINT "budgets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "budget_lines" (
    "id" UUID NOT NULL,
    "temple_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "budget_id" UUID NOT NULL,
    "category_id" UUID NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,

    CONSTRAINT "budget_lines_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "vendors_temple_id_name_key" ON "vendors"("temple_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "vendors_id_temple_id_key" ON "vendors"("id", "temple_id");

-- CreateIndex
CREATE UNIQUE INDEX "expense_categories_temple_id_name_key" ON "expense_categories"("temple_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "expense_categories_id_temple_id_key" ON "expense_categories"("id", "temple_id");

-- CreateIndex
CREATE UNIQUE INDEX "expenses_journal_entry_id_key" ON "expenses"("journal_entry_id");

-- CreateIndex
CREATE INDEX "expenses_temple_id_status_date_idx" ON "expenses"("temple_id", "status", "date");

-- CreateIndex
CREATE UNIQUE INDEX "expenses_temple_id_ref_no_key" ON "expenses"("temple_id", "ref_no");

-- CreateIndex
CREATE UNIQUE INDEX "expenses_id_temple_id_key" ON "expenses"("id", "temple_id");

-- CreateIndex
CREATE INDEX "expense_approvals_expense_id_idx" ON "expense_approvals"("expense_id");

-- CreateIndex
CREATE UNIQUE INDEX "payments_journal_entry_id_key" ON "payments"("journal_entry_id");

-- CreateIndex
CREATE INDEX "payments_expense_id_idx" ON "payments"("expense_id");

-- CreateIndex
CREATE UNIQUE INDEX "payments_temple_id_voucher_no_key" ON "payments"("temple_id", "voucher_no");

-- CreateIndex
CREATE UNIQUE INDEX "payments_temple_id_idempotency_key_key" ON "payments"("temple_id", "idempotency_key");

-- CreateIndex
CREATE UNIQUE INDEX "budgets_financial_year_id_key" ON "budgets"("financial_year_id");

-- CreateIndex
CREATE UNIQUE INDEX "budgets_id_temple_id_key" ON "budgets"("id", "temple_id");

-- CreateIndex
CREATE UNIQUE INDEX "budget_lines_budget_id_category_id_key" ON "budget_lines"("budget_id", "category_id");

-- AddForeignKey
ALTER TABLE "vendors" ADD CONSTRAINT "vendors_temple_id_fkey" FOREIGN KEY ("temple_id") REFERENCES "temples"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expense_categories" ADD CONSTRAINT "expense_categories_temple_id_fkey" FOREIGN KEY ("temple_id") REFERENCES "temples"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_temple_id_fkey" FOREIGN KEY ("temple_id") REFERENCES "temples"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_category_id_temple_id_fkey" FOREIGN KEY ("category_id", "temple_id") REFERENCES "expense_categories"("id", "temple_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_vendor_id_temple_id_fkey" FOREIGN KEY ("vendor_id", "temple_id") REFERENCES "vendors"("id", "temple_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expense_approvals" ADD CONSTRAINT "expense_approvals_expense_id_temple_id_fkey" FOREIGN KEY ("expense_id", "temple_id") REFERENCES "expenses"("id", "temple_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_expense_id_temple_id_fkey" FOREIGN KEY ("expense_id", "temple_id") REFERENCES "expenses"("id", "temple_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "budgets" ADD CONSTRAINT "budgets_temple_id_fkey" FOREIGN KEY ("temple_id") REFERENCES "temples"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "budgets" ADD CONSTRAINT "budgets_financial_year_id_fkey" FOREIGN KEY ("financial_year_id") REFERENCES "financial_years"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "budget_lines" ADD CONSTRAINT "budget_lines_budget_id_temple_id_fkey" FOREIGN KEY ("budget_id", "temple_id") REFERENCES "budgets"("id", "temple_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "budget_lines" ADD CONSTRAINT "budget_lines_category_id_temple_id_fkey" FOREIGN KEY ("category_id", "temple_id") REFERENCES "expense_categories"("id", "temple_id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Added by hand: rules Prisma cannot express.
ALTER TABLE "expenses"
  ADD CONSTRAINT "expenses_amounts" CHECK ("amount" > 0 AND "paid_amount" >= 0 AND "paid_amount" <= "amount"),
  ADD CONSTRAINT "expenses_status" CHECK ("status" IN ('DRAFT','SUBMITTED','APPROVED','PAID','REJECTED','CANCELLED')),
  -- Whoever entered, last edited or submitted an expense cannot approve it.
  ADD CONSTRAINT "expenses_approver" CHECK ("approved_by" IS NULL OR
    ("approved_by" <> "created_by" AND "approved_by" IS DISTINCT FROM "edited_by" AND "approved_by" IS DISTINCT FROM "submitted_by")),
  ADD CONSTRAINT "expenses_approved" CHECK ("status" NOT IN ('APPROVED','PAID') OR ("approved_by" IS NOT NULL AND "journal_entry_id" IS NOT NULL));
CREATE UNIQUE INDEX "expenses_live_bill" ON "expenses" ("temple_id", "vendor_id", lower("bill_number"))
  WHERE "bill_number" IS NOT NULL AND "status" <> 'CANCELLED';
ALTER TABLE "payments" ADD CONSTRAINT "payments_amount" CHECK ("amount" > 0);
CREATE UNIQUE INDEX "payments_live_reference" ON "payments" ("expense_id", "reference") WHERE "reference" IS NOT NULL AND "status" = 'PAID';
ALTER TABLE "budget_lines" ADD CONSTRAINT "budget_lines_amount" CHECK ("amount" > 0);
ALTER TABLE "budgets" ADD CONSTRAINT "budgets_approver" CHECK ("approved_by" IS NULL OR "approved_by" <> "updated_by");

CREATE FUNCTION expenses_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'Expenses are cancelled, not deleted'; END IF;
  -- Once posted to the books, only payment progress and status may change.
  IF OLD.journal_entry_id IS NOT NULL AND
    (NEW.amount, NEW.date, NEW.category_id, NEW.vendor_id, NEW.payee_name, NEW.description, NEW.bill_number, NEW.approved_by, NEW.journal_entry_id)
    IS DISTINCT FROM
    (OLD.amount, OLD.date, OLD.category_id, OLD.vendor_id, OLD.payee_name, OLD.description, OLD.bill_number, OLD.approved_by, OLD.journal_entry_id)
  THEN RAISE EXCEPTION 'An approved expense cannot be edited'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "expenses_guard" BEFORE UPDATE OR DELETE ON "expenses" FOR EACH ROW EXECUTE FUNCTION expenses_guard();

CREATE FUNCTION payments_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'Payments are reversed, not deleted'; END IF;
  IF OLD.status <> 'PAID' OR NEW.status <> 'REVERSED' OR
    (NEW.amount, NEW.date, NEW.expense_id, NEW.voucher_no, NEW.method, NEW.reference, NEW.bank_account_id, NEW.paid_by, NEW.journal_entry_id)
    IS DISTINCT FROM
    (OLD.amount, OLD.date, OLD.expense_id, OLD.voucher_no, OLD.method, OLD.reference, OLD.bank_account_id, OLD.paid_by, OLD.journal_entry_id)
  THEN RAISE EXCEPTION 'A payment can only be reversed'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "payments_guard" BEFORE UPDATE OR DELETE ON "payments" FOR EACH ROW EXECUTE FUNCTION payments_guard();
