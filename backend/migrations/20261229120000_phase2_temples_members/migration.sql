-- CreateTable
CREATE TABLE "permissions" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "permissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "role_permissions" (
    "role_id" UUID NOT NULL,
    "permission_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "role_permissions_pkey" PRIMARY KEY ("role_id","permission_id")
);

-- CreateTable
CREATE TABLE "temples" (
    "id" UUID NOT NULL,
    "organisation_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "name_ta" TEXT,
    "address" TEXT,
    "city" TEXT,
    "district" TEXT,
    "state" TEXT,
    "pincode" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "fy_start_month" INTEGER NOT NULL DEFAULT 4,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "temples_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_temple_access" (
    "user_id" UUID NOT NULL,
    "temple_id" UUID NOT NULL,
    "role_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "user_temple_access_pkey" PRIMARY KEY ("user_id","temple_id","role_id")
);

-- CreateTable
CREATE TABLE "temple_bank_accounts" (
    "id" UUID NOT NULL,
    "temple_id" UUID NOT NULL,
    "bank_name" TEXT NOT NULL,
    "branch" TEXT,
    "account_name" TEXT NOT NULL,
    "account_number" TEXT NOT NULL,
    "ifsc" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "temple_bank_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "temple_counters" (
    "temple_id" UUID NOT NULL,
    "series" TEXT NOT NULL,
    "last_value" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "temple_counters_pkey" PRIMARY KEY ("temple_id","series")
);

-- CreateTable
CREATE TABLE "members" (
    "id" UUID NOT NULL,
    "temple_id" UUID NOT NULL,
    "member_code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "name_ta" TEXT,
    "gender" TEXT,
    "date_of_birth" DATE,
    "phone" TEXT,
    "email" TEXT,
    "address" TEXT,
    "city" TEXT,
    "district" TEXT,
    "state" TEXT,
    "pincode" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "joined_on" DATE,
    "notes" TEXT,
    "photo_file" TEXT,
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "families" (
    "id" UUID NOT NULL,
    "temple_id" UUID NOT NULL,
    "family_code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "address" TEXT,
    "head_member_id" UUID,
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "families_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "family_members" (
    "member_id" UUID NOT NULL,
    "family_id" UUID NOT NULL,
    "temple_id" UUID NOT NULL,
    "relationship" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "family_members_pkey" PRIMARY KEY ("member_id")
);

-- CreateTable
CREATE TABLE "committees" (
    "id" UUID NOT NULL,
    "temple_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'COMMITTEE',
    "description" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "committees_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "committee_members" (
    "id" UUID NOT NULL,
    "committee_id" UUID NOT NULL,
    "temple_id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "position" TEXT NOT NULL,
    "responsibilities" TEXT,
    "start_date" DATE,
    "end_date" DATE,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "committee_members_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "permissions_code_key" ON "permissions"("code");

-- CreateIndex
CREATE UNIQUE INDEX "temples_code_key" ON "temples"("code");

-- CreateIndex
CREATE INDEX "temples_organisation_id_idx" ON "temples"("organisation_id");

-- CreateIndex
CREATE INDEX "user_temple_access_temple_id_idx" ON "user_temple_access"("temple_id");

-- CreateIndex
CREATE UNIQUE INDEX "temple_bank_accounts_temple_id_account_number_key" ON "temple_bank_accounts"("temple_id", "account_number");

-- CreateIndex
CREATE UNIQUE INDEX "members_member_code_key" ON "members"("member_code");

-- CreateIndex
CREATE INDEX "members_temple_id_status_idx" ON "members"("temple_id", "status");

-- CreateIndex
CREATE INDEX "members_temple_id_name_idx" ON "members"("temple_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "members_id_temple_id_key" ON "members"("id", "temple_id");

-- CreateIndex
CREATE UNIQUE INDEX "families_family_code_key" ON "families"("family_code");

-- CreateIndex
CREATE INDEX "families_temple_id_idx" ON "families"("temple_id");

-- CreateIndex
CREATE UNIQUE INDEX "families_id_temple_id_key" ON "families"("id", "temple_id");

-- CreateIndex
CREATE INDEX "family_members_family_id_idx" ON "family_members"("family_id");

-- CreateIndex
CREATE UNIQUE INDEX "family_members_member_id_temple_id_key" ON "family_members"("member_id", "temple_id");

-- CreateIndex
CREATE UNIQUE INDEX "committees_temple_id_name_key" ON "committees"("temple_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "committees_id_temple_id_key" ON "committees"("id", "temple_id");

-- CreateIndex
CREATE INDEX "committee_members_committee_id_idx" ON "committee_members"("committee_id");

-- CreateIndex
CREATE INDEX "committee_members_member_id_idx" ON "committee_members"("member_id");

-- AddForeignKey
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_permission_id_fkey" FOREIGN KEY ("permission_id") REFERENCES "permissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "temples" ADD CONSTRAINT "temples_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_temple_access" ADD CONSTRAINT "user_temple_access_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_temple_access" ADD CONSTRAINT "user_temple_access_temple_id_fkey" FOREIGN KEY ("temple_id") REFERENCES "temples"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_temple_access" ADD CONSTRAINT "user_temple_access_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "temple_bank_accounts" ADD CONSTRAINT "temple_bank_accounts_temple_id_fkey" FOREIGN KEY ("temple_id") REFERENCES "temples"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "temple_counters" ADD CONSTRAINT "temple_counters_temple_id_fkey" FOREIGN KEY ("temple_id") REFERENCES "temples"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "members" ADD CONSTRAINT "members_temple_id_fkey" FOREIGN KEY ("temple_id") REFERENCES "temples"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "families" ADD CONSTRAINT "families_temple_id_fkey" FOREIGN KEY ("temple_id") REFERENCES "temples"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "family_members" ADD CONSTRAINT "family_members_family_id_temple_id_fkey" FOREIGN KEY ("family_id", "temple_id") REFERENCES "families"("id", "temple_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "family_members" ADD CONSTRAINT "family_members_member_id_temple_id_fkey" FOREIGN KEY ("member_id", "temple_id") REFERENCES "members"("id", "temple_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "committees" ADD CONSTRAINT "committees_temple_id_fkey" FOREIGN KEY ("temple_id") REFERENCES "temples"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "committee_members" ADD CONSTRAINT "committee_members_committee_id_temple_id_fkey" FOREIGN KEY ("committee_id", "temple_id") REFERENCES "committees"("id", "temple_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "committee_members" ADD CONSTRAINT "committee_members_member_id_temple_id_fkey" FOREIGN KEY ("member_id", "temple_id") REFERENCES "members"("id", "temple_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Value checks
ALTER TABLE "temples" ADD CONSTRAINT "temples_fy_start_month_check" CHECK ("fy_start_month" BETWEEN 1 AND 12);
ALTER TABLE "members" ADD CONSTRAINT "members_status_check" CHECK ("status" IN ('ACTIVE','INACTIVE','TRANSFERRED','DECEASED'));
ALTER TABLE "members" ADD CONSTRAINT "members_gender_check" CHECK ("gender" IN ('MALE','FEMALE','OTHER'));
ALTER TABLE "committees" ADD CONSTRAINT "committees_kind_check" CHECK ("kind" IN ('TRUSTEE_BOARD','COMMITTEE'));
