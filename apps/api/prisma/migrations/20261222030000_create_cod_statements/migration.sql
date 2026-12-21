-- CreateTable
CREATE TABLE "cod_batches" (
    "id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "carrier" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "gross" BIGINT NOT NULL,
    "fee" BIGINT NOT NULL,
    "net" BIGINT NOT NULL,
    "statement_date" TIMESTAMPTZ NOT NULL,
    "status" TEXT NOT NULL,

    CONSTRAINT "cod_batches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cod_batch_lines" (
    "id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "batch_id" UUID NOT NULL,
    "shipment_id" UUID,
    "payment_id" UUID,
    "tracking" TEXT NOT NULL,
    "gross" BIGINT NOT NULL,
    "fee" BIGINT NOT NULL,
    "net" BIGINT NOT NULL,
    "status" TEXT NOT NULL,
    "matched_at" TIMESTAMPTZ,

    CONSTRAINT "cod_batch_lines_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "cod_batches_statement_date_id_idx" ON "cod_batches"("statement_date", "id");

-- CreateIndex
CREATE UNIQUE INDEX "cod_batches_carrier_reference_key" ON "cod_batches"("carrier", "reference");

-- CreateIndex
CREATE INDEX "cod_batch_lines_shipment_id_idx" ON "cod_batch_lines"("shipment_id");

-- CreateIndex
CREATE INDEX "cod_batch_lines_payment_id_idx" ON "cod_batch_lines"("payment_id");

-- CreateIndex
CREATE UNIQUE INDEX "cod_batch_lines_batch_id_tracking_key" ON "cod_batch_lines"("batch_id", "tracking");

-- AddForeignKey
ALTER TABLE "cod_batch_lines" ADD CONSTRAINT "cod_batch_lines_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "cod_batches"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "cod_batch_lines" ADD CONSTRAINT "cod_batch_lines_shipment_id_fkey" FOREIGN KEY ("shipment_id") REFERENCES "shipments"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "cod_batch_lines" ADD CONSTRAINT "cod_batch_lines_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "payments"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "cod_batches" ADD CONSTRAINT "cod_batches_balanced_amounts"
  CHECK (gross >= 0 AND fee >= 0 AND net >= 0 AND gross::numeric = fee::numeric + net::numeric);

ALTER TABLE "cod_batch_lines" ADD CONSTRAINT "cod_batch_lines_balanced_amounts"
  CHECK (gross >= 0 AND fee >= 0 AND net >= 0 AND gross::numeric = fee::numeric + net::numeric);
