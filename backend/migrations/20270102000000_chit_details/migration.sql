ALTER TABLE "chit_groups"
  ADD COLUMN "registration_number" TEXT,
  ADD COLUMN "registration_date" DATE,
  ADD COLUMN "foreman_name" TEXT,
  ADD COLUMN "auction_day" INTEGER,
  ADD COLUMN "auction_place" TEXT,
  ADD COLUMN "remarks" TEXT;

ALTER TABLE "chit_members"
  ADD COLUMN "nominee_name" TEXT,
  ADD COLUMN "nominee_relation" TEXT,
  ADD COLUMN "nominee_phone" TEXT;
