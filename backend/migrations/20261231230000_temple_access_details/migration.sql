ALTER TABLE "users" ADD COLUMN "phone" TEXT;

ALTER TABLE "user_temple_access"
  ADD COLUMN "valid_until" DATE,
  ADD COLUMN "note" TEXT;
