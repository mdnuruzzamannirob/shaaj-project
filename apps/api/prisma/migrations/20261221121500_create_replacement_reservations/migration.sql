CREATE TABLE "exchanges" (
  "id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "return_id" UUID NOT NULL REFERENCES "returns"("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  "variant_id" UUID NOT NULL REFERENCES "variants"("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  "stock_id" UUID REFERENCES "stock"("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  "shipment_id" UUID REFERENCES "shipments"("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  "status" TEXT NOT NULL,
  "reason" TEXT,
  CONSTRAINT "exchanges_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "exchanges_return_id_key" ON "exchanges"("return_id");
CREATE INDEX "exchanges_variant_id_idx" ON "exchanges"("variant_id");
CREATE INDEX "exchanges_stock_id_idx" ON "exchanges"("stock_id");
CREATE INDEX "exchanges_shipment_id_idx" ON "exchanges"("shipment_id");
ALTER TABLE "reservations" ADD COLUMN "exchange_id" UUID;
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_exchange_id_fkey" FOREIGN KEY ("exchange_id") REFERENCES "exchanges"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
CREATE UNIQUE INDEX "reservations_exchange_id_key" ON "reservations"("exchange_id");
