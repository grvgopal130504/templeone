ALTER TABLE "vouchers"
  ADD COLUMN "party_name" TEXT,
  ADD COLUMN "reference_no" TEXT,
  ADD COLUMN "reference_date" DATE;

-- The new details are part of the voucher, so posting freezes them too.
CREATE OR REPLACE FUNCTION vouchers_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'Vouchers are cancelled or reversed, not deleted'; END IF;
  IF OLD.journal_entry_id IS NOT NULL AND
    (NEW.type, NEW.date, NEW.narration, NEW.party_name, NEW.reference_no, NEW.reference_date, NEW.lines, NEW.created_by, NEW.approved_by, NEW.journal_entry_id)
    IS DISTINCT FROM (OLD.type, OLD.date, OLD.narration, OLD.party_name, OLD.reference_no, OLD.reference_date, OLD.lines, OLD.created_by, OLD.approved_by, OLD.journal_entry_id)
  THEN RAISE EXCEPTION 'A posted voucher cannot be edited'; END IF;
  RETURN NEW;
END $$;
