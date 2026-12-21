ALTER TABLE "shipments" ADD COLUMN "warehouse_id" UUID, ADD COLUMN "handover_reference" TEXT, ADD COLUMN "dispatched_at" TIMESTAMPTZ;
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_warehouse_id_fkey" FOREIGN KEY ("warehouse_id") REFERENCES "warehouses"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
CREATE INDEX "shipments_warehouse_id_idx" ON "shipments"("warehouse_id");
CREATE TABLE "shipment_lines" (
  "id" UUID NOT NULL, "shipment_id" UUID NOT NULL, "order_line_id" UUID NOT NULL, "quantity" INTEGER NOT NULL CHECK ("quantity" > 0),
  CONSTRAINT "shipment_lines_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "shipment_lines_shipment_id_fkey" FOREIGN KEY ("shipment_id") REFERENCES "shipments"("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT "shipment_lines_order_line_id_fkey" FOREIGN KEY ("order_line_id") REFERENCES "order_lines"("id") ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE UNIQUE INDEX "shipment_lines_shipment_id_order_line_id_key" ON "shipment_lines"("shipment_id", "order_line_id");
CREATE INDEX "shipment_lines_order_line_id_idx" ON "shipment_lines"("order_line_id");
