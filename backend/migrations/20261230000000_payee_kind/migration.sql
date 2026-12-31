-- Priests and employees are paid through the same expense flow as suppliers.
ALTER TABLE "vendors" ADD COLUMN "kind" TEXT NOT NULL DEFAULT 'SUPPLIER';
ALTER TABLE "vendors" ADD CONSTRAINT "vendors_kind_check" CHECK ("kind" IN ('SUPPLIER', 'PRIEST', 'EMPLOYEE'));
