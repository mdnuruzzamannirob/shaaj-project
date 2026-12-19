BEGIN;

-- CreateTable
CREATE TABLE "cost_issues" (
    "id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lot_id" UUID NOT NULL,
    "order_line_id" UUID NOT NULL,
    "shipment_id" UUID NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unit_cost" BIGINT NOT NULL,
    "role" TEXT NOT NULL,
    "operation_key" TEXT NOT NULL,

    CONSTRAINT "cost_issues_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shipments" (
    "id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "order_id" UUID NOT NULL,
    "carrier" TEXT NOT NULL,
    "tracking" TEXT,
    "status" TEXT NOT NULL,

    CONSTRAINT "shipments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "cost_issues_operation_key_key" ON "cost_issues"("operation_key");

-- CreateIndex
CREATE INDEX "cost_issues_lot_id_idx" ON "cost_issues"("lot_id");

-- CreateIndex
CREATE INDEX "cost_issues_order_line_id_idx" ON "cost_issues"("order_line_id");

-- CreateIndex
CREATE INDEX "cost_issues_shipment_id_idx" ON "cost_issues"("shipment_id");

-- CreateIndex
CREATE INDEX "shipments_order_id_idx" ON "shipments"("order_id");

-- CreateIndex
CREATE UNIQUE INDEX "shipments_carrier_tracking_key" ON "shipments"("carrier", "tracking");

-- AddForeignKey
ALTER TABLE "cost_issues" ADD CONSTRAINT "cost_issues_lot_id_fkey" FOREIGN KEY ("lot_id") REFERENCES "stock_lots"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "cost_issues" ADD CONSTRAINT "cost_issues_order_line_id_fkey" FOREIGN KEY ("order_line_id") REFERENCES "order_lines"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "cost_issues" ADD CONSTRAINT "cost_issues_shipment_id_fkey" FOREIGN KEY ("shipment_id") REFERENCES "shipments"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "cost_issues" ADD CONSTRAINT "cost_issues_valid_quantity_and_cost" CHECK ("quantity" > 0 AND "unit_cost" >= 0);

ALTER TABLE "movements" ADD COLUMN "order_line_id" UUID;

ALTER TABLE "movements" ADD CONSTRAINT "movements_order_line_id_fkey" FOREIGN KEY ("order_line_id") REFERENCES "order_lines"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

CREATE INDEX "movements_order_line_id_idx" ON "movements"("order_line_id");

COMMIT;
