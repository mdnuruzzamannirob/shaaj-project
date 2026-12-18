-- CreateTable
CREATE TABLE "locations" (
    "id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "parent_id" UUID,
    "parent_code" TEXT,
    "level" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "locations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "locations_code_key" ON "locations"("code");

-- CreateIndex
CREATE INDEX "locations_parent_id_idx" ON "locations"("parent_id");

-- CreateIndex
CREATE UNIQUE INDEX "locations_id_code_key" ON "locations"("id", "code");

-- AddForeignKey
ALTER TABLE "locations" ADD CONSTRAINT "locations_parent_id_parent_code_fkey" FOREIGN KEY ("parent_id", "parent_code") REFERENCES "locations"("id", "code") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- Constrain parent levels by the verified administrative code prefix and composite FK.
ALTER TABLE "locations" ADD CONSTRAINT "locations_valid_hierarchy" CHECK (
  ("level" = 'division' AND "code" ~ '^[0-9]{2}$' AND "parent_id" IS NULL AND "parent_code" IS NULL)
  OR ("level" = 'district' AND "code" ~ '^[0-9]{4}$' AND "parent_id" IS NOT NULL AND "parent_code" IS NOT NULL AND "parent_code" = left("code", 2))
  OR ("level" = 'upazila' AND "code" ~ '^[0-9]{8}$' AND "parent_id" IS NOT NULL AND "parent_code" IS NOT NULL AND "parent_code" = left("code", 4))
);
