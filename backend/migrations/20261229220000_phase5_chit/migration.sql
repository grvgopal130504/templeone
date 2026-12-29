-- AlterTable
ALTER TABLE "accounts" ADD COLUMN     "book" TEXT NOT NULL DEFAULT 'TEMPLE';

-- AlterTable
ALTER TABLE "journal_entries" ADD COLUMN     "book" TEXT NOT NULL DEFAULT 'TEMPLE';

-- AlterTable
ALTER TABLE "temple_bank_accounts" ADD COLUMN     "is_chit" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "chit_schemes" (
    "id" UUID NOT NULL,
    "temple_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "name" TEXT NOT NULL,
    "chit_value" DECIMAL(18,2) NOT NULL,
    "tickets" INTEGER NOT NULL,
    "commission_percent" DECIMAL(5,2) NOT NULL,
    "max_discount_percent" DECIMAL(5,2) NOT NULL,
    "dividend_method" TEXT NOT NULL,
    "rounding_unit" DECIMAL(18,2) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "chit_schemes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chit_groups" (
    "id" UUID NOT NULL,
    "temple_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "scheme_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "chit_value" DECIMAL(18,2) NOT NULL,
    "tickets" INTEGER NOT NULL,
    "commission_percent" DECIMAL(5,2) NOT NULL,
    "max_discount_percent" DECIMAL(5,2) NOT NULL,
    "dividend_method" TEXT NOT NULL,
    "rounding_unit" DECIMAL(18,2) NOT NULL,
    "start_date" DATE NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'FORMING',

    CONSTRAINT "chit_groups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chit_members" (
    "id" UUID NOT NULL,
    "temple_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "group_id" UUID NOT NULL,
    "ticket_no" INTEGER NOT NULL,
    "member_id" UUID NOT NULL,

    CONSTRAINT "chit_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chit_auctions" (
    "id" UUID NOT NULL,
    "temple_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "group_id" UUID NOT NULL,
    "month" INTEGER NOT NULL,
    "date" DATE NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "winner_id" UUID,
    "method" TEXT,
    "discount" DECIMAL(18,2),
    "commission" DECIMAL(18,2),
    "prize" DECIMAL(18,2),
    "closed_by" UUID,
    "journal_entry_id" UUID,

    CONSTRAINT "chit_auctions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chit_bids" (
    "id" UUID NOT NULL,
    "temple_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "auction_id" UUID NOT NULL,
    "ticket_id" UUID NOT NULL,
    "discount" DECIMAL(18,2) NOT NULL,

    CONSTRAINT "chit_bids_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chit_contributions" (
    "id" UUID NOT NULL,
    "temple_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "ticket_id" UUID NOT NULL,
    "auction_id" UUID NOT NULL,
    "month" INTEGER NOT NULL,
    "gross" DECIMAL(18,2) NOT NULL,
    "share" DECIMAL(18,2) NOT NULL,
    "dividend" DECIMAL(18,2) NOT NULL,
    "net" DECIMAL(18,2) NOT NULL,
    "paid" DECIMAL(18,2) NOT NULL DEFAULT 0,

    CONSTRAINT "chit_contributions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chit_payments" (
    "id" UUID NOT NULL,
    "temple_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "ticket_id" UUID NOT NULL,
    "receipt_no" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "method" TEXT NOT NULL,
    "reference" TEXT,
    "bank_account_id" UUID,
    "status" TEXT NOT NULL DEFAULT 'PAID',
    "reverse_reason" TEXT,
    "journal_entry_id" UUID NOT NULL,
    "allocations" JSONB NOT NULL,
    "collected_by" UUID NOT NULL,
    "idempotency_key" UUID NOT NULL,

    CONSTRAINT "chit_payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chit_payouts" (
    "id" UUID NOT NULL,
    "temple_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "ticket_id" UUID NOT NULL,
    "auction_id" UUID,
    "kind" TEXT NOT NULL,
    "voucher_no" TEXT NOT NULL,
    "guarantor" TEXT,
    "date" DATE NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "method" TEXT NOT NULL,
    "reference" TEXT,
    "bank_account_id" UUID,
    "status" TEXT NOT NULL DEFAULT 'PAID',
    "reverse_reason" TEXT,
    "journal_entry_id" UUID NOT NULL,
    "paid_by" UUID NOT NULL,

    CONSTRAINT "chit_payouts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "chit_schemes_temple_id_name_key" ON "chit_schemes"("temple_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "chit_schemes_id_temple_id_key" ON "chit_schemes"("id", "temple_id");

-- CreateIndex
CREATE UNIQUE INDEX "chit_groups_temple_id_code_key" ON "chit_groups"("temple_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "chit_groups_id_temple_id_key" ON "chit_groups"("id", "temple_id");

-- CreateIndex
CREATE UNIQUE INDEX "chit_members_group_id_ticket_no_key" ON "chit_members"("group_id", "ticket_no");

-- CreateIndex
CREATE UNIQUE INDEX "chit_members_id_temple_id_key" ON "chit_members"("id", "temple_id");

-- CreateIndex
CREATE UNIQUE INDEX "chit_auctions_winner_id_key" ON "chit_auctions"("winner_id");

-- CreateIndex
CREATE UNIQUE INDEX "chit_auctions_journal_entry_id_key" ON "chit_auctions"("journal_entry_id");

-- CreateIndex
CREATE UNIQUE INDEX "chit_auctions_group_id_month_key" ON "chit_auctions"("group_id", "month");

-- CreateIndex
CREATE UNIQUE INDEX "chit_auctions_id_temple_id_key" ON "chit_auctions"("id", "temple_id");

-- CreateIndex
CREATE UNIQUE INDEX "chit_bids_auction_id_ticket_id_key" ON "chit_bids"("auction_id", "ticket_id");

-- CreateIndex
CREATE UNIQUE INDEX "chit_contributions_ticket_id_month_key" ON "chit_contributions"("ticket_id", "month");

-- CreateIndex
CREATE UNIQUE INDEX "chit_payments_journal_entry_id_key" ON "chit_payments"("journal_entry_id");

-- CreateIndex
CREATE UNIQUE INDEX "chit_payments_temple_id_receipt_no_key" ON "chit_payments"("temple_id", "receipt_no");

-- CreateIndex
CREATE UNIQUE INDEX "chit_payments_temple_id_idempotency_key_key" ON "chit_payments"("temple_id", "idempotency_key");

-- CreateIndex
CREATE UNIQUE INDEX "chit_payouts_journal_entry_id_key" ON "chit_payouts"("journal_entry_id");

-- CreateIndex
CREATE UNIQUE INDEX "chit_payouts_temple_id_voucher_no_key" ON "chit_payouts"("temple_id", "voucher_no");

-- AddForeignKey
ALTER TABLE "chit_groups" ADD CONSTRAINT "chit_groups_scheme_id_temple_id_fkey" FOREIGN KEY ("scheme_id", "temple_id") REFERENCES "chit_schemes"("id", "temple_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chit_members" ADD CONSTRAINT "chit_members_group_id_temple_id_fkey" FOREIGN KEY ("group_id", "temple_id") REFERENCES "chit_groups"("id", "temple_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chit_members" ADD CONSTRAINT "chit_members_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "members"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chit_auctions" ADD CONSTRAINT "chit_auctions_group_id_temple_id_fkey" FOREIGN KEY ("group_id", "temple_id") REFERENCES "chit_groups"("id", "temple_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chit_auctions" ADD CONSTRAINT "chit_auctions_winner_id_fkey" FOREIGN KEY ("winner_id") REFERENCES "chit_members"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chit_bids" ADD CONSTRAINT "chit_bids_auction_id_temple_id_fkey" FOREIGN KEY ("auction_id", "temple_id") REFERENCES "chit_auctions"("id", "temple_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chit_bids" ADD CONSTRAINT "chit_bids_ticket_id_temple_id_fkey" FOREIGN KEY ("ticket_id", "temple_id") REFERENCES "chit_members"("id", "temple_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chit_contributions" ADD CONSTRAINT "chit_contributions_ticket_id_temple_id_fkey" FOREIGN KEY ("ticket_id", "temple_id") REFERENCES "chit_members"("id", "temple_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chit_contributions" ADD CONSTRAINT "chit_contributions_auction_id_temple_id_fkey" FOREIGN KEY ("auction_id", "temple_id") REFERENCES "chit_auctions"("id", "temple_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chit_payments" ADD CONSTRAINT "chit_payments_ticket_id_temple_id_fkey" FOREIGN KEY ("ticket_id", "temple_id") REFERENCES "chit_members"("id", "temple_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chit_payouts" ADD CONSTRAINT "chit_payouts_ticket_id_temple_id_fkey" FOREIGN KEY ("ticket_id", "temple_id") REFERENCES "chit_members"("id", "temple_id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Added by hand.
ALTER TABLE "chit_contributions" ADD CONSTRAINT "chit_contributions_amounts" CHECK ("paid" >= 0 AND "paid" <= "net" AND "net" = "gross" - "dividend" AND "net" >= 0);
ALTER TABLE "chit_payments" ADD CONSTRAINT "chit_payments_amount" CHECK ("amount" > 0);
ALTER TABLE "chit_payouts" ADD CONSTRAINT "chit_payouts_amount" CHECK ("amount" > 0);
CREATE UNIQUE INDEX "chit_payouts_live" ON "chit_payouts" ("ticket_id", "kind") WHERE "status" = 'PAID';
ALTER TABLE "journal_entries" ADD CONSTRAINT "journal_entries_book" CHECK ("book" IN ('TEMPLE', 'CHIT'));

-- A line may only use an account of its entry's book, so chit and temple money cannot mix.
CREATE FUNCTION journal_line_book_check() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (SELECT book FROM journal_entries WHERE id = NEW.entry_id) <> (SELECT book FROM accounts WHERE id = NEW.account_id) THEN
    RAISE EXCEPTION 'Temple and chit accounts cannot be mixed';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "journal_line_book" BEFORE INSERT ON "journal_entry_lines" FOR EACH ROW EXECUTE FUNCTION journal_line_book_check();
