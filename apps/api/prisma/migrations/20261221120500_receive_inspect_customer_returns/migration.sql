ALTER TABLE "returns"
  ADD COLUMN "received_quantity" INTEGER,
  ADD COLUMN "receipt_reason" TEXT,
  ADD COLUMN "damaged" INTEGER,
  ADD COLUMN "inspection_reason" TEXT,
  ADD COLUMN "inspected_at" TIMESTAMPTZ,
  ADD COLUMN "inspection_warehouse_id" UUID,
  ADD CONSTRAINT "returns_received_quantity_check" CHECK ("received_quantity" BETWEEN 1 AND "quantity"),
  ADD CONSTRAINT "returns_inspection_counts_check" CHECK (
    "damaged" IS NULL OR (
      "damaged" >= 0 AND "sellable" IS NOT NULL AND "received_quantity" IS NOT NULL
      AND "damaged"::bigint + "sellable" = "received_quantity"
      AND "inspection_warehouse_id" IS NOT NULL AND "inspected_at" IS NOT NULL
    )
  ),
  ADD CONSTRAINT "returns_inspection_warehouse_id_fkey"
    FOREIGN KEY ("inspection_warehouse_id") REFERENCES "warehouses"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
CREATE INDEX "returns_inspection_warehouse_id_idx" ON "returns"("inspection_warehouse_id");
