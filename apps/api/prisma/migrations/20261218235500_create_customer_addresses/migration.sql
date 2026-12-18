-- CreateTable
CREATE TABLE "addresses" (
    "id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "customer_id" UUID NOT NULL,
    "location_id" UUID NOT NULL,
    "recipient" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "street" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "deleted_at" TIMESTAMPTZ,

    CONSTRAINT "addresses_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "addresses_customer_id_kind_idx" ON "addresses"("customer_id", "kind");

-- CreateIndex
CREATE INDEX "addresses_location_id_idx" ON "addresses"("location_id");

-- AddForeignKey
ALTER TABLE "addresses" ADD CONSTRAINT "addresses_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "addresses" ADD CONSTRAINT "addresses_location_id_fkey" FOREIGN KEY ("location_id") REFERENCES "locations"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "addresses" ADD CONSTRAINT "addresses_valid_kind"
  CHECK ("kind" IN ('shipping', 'billing'));
CREATE UNIQUE INDEX "addresses_one_current_default_per_kind"
  ON "addresses" ("customer_id", "kind")
  WHERE "is_default" AND "deleted_at" IS NULL;
