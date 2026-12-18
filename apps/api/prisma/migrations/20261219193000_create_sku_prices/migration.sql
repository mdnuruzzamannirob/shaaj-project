-- CreateTable
CREATE TABLE "prices" (
    "id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "variant_id" UUID NOT NULL,
    "regular" BIGINT NOT NULL,
    "sale" BIGINT,
    "starts_at" TIMESTAMPTZ,
    "ends_at" TIMESTAMPTZ,

    CONSTRAINT "prices_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "prices_variant_id_key" ON "prices"("variant_id");

-- AddForeignKey
ALTER TABLE "prices" ADD CONSTRAINT "prices_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "variants"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "prices" ADD CONSTRAINT "prices_valid_money"
  CHECK ("regular" BETWEEN 0 AND 9007199254740991 AND ("sale" IS NULL OR ("sale" >= 0 AND "sale" < "regular")));
ALTER TABLE "prices" ADD CONSTRAINT "prices_valid_sale_window"
  CHECK (
    ("sale" IS NULL AND "starts_at" IS NULL AND "ends_at" IS NULL)
    OR ("sale" IS NOT NULL AND "starts_at" IS NOT NULL AND "ends_at" IS NOT NULL AND "starts_at" < "ends_at")
  );
