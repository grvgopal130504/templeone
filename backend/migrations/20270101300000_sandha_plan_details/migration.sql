ALTER TABLE "subscriptions"
  ADD COLUMN "collector_id" UUID,
  ADD COLUMN "collection_day" INTEGER,
  ADD COLUMN "remarks" TEXT;
