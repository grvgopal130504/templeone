-- Whoever approved an expense cannot pay it. Checked on new payments only.
CREATE FUNCTION payments_payer_check() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM expenses WHERE id = NEW.expense_id AND approved_by = NEW.paid_by) THEN
    RAISE EXCEPTION 'The approver of an expense cannot pay it';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "payments_payer_check" BEFORE INSERT ON "payments" FOR EACH ROW EXECUTE FUNCTION payments_payer_check();
