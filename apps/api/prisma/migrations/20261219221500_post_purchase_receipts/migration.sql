-- CreateTable
CREATE TABLE "stock_lots" (
    "id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "receipt_line_id" UUID NOT NULL,
    "stock_id" UUID NOT NULL,
    "unit_cost" BIGINT NOT NULL,
    "sellable_qty" INTEGER NOT NULL DEFAULT 0,
    "quarantine_qty" INTEGER NOT NULL DEFAULT 0,
    "damaged_qty" INTEGER NOT NULL DEFAULT 0,
    "received_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "stock_lots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "receipts" (
    "id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "purchase_id" UUID NOT NULL,
    "warehouse_id" UUID NOT NULL,
    "staff_id" UUID NOT NULL,
    "reference" TEXT NOT NULL,
    "received_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "receipts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "receipt_lines" (
    "id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "receipt_id" UUID NOT NULL,
    "line_id" UUID NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unit_cost" BIGINT NOT NULL,

    CONSTRAINT "receipt_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "supplier_entries" (
    "id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "supplier_id" UUID NOT NULL,
    "receipt_id" UUID,
    "actor_id" UUID,
    "kind" TEXT NOT NULL,
    "amount" BIGINT NOT NULL,
    "reference" TEXT NOT NULL,
    "event_key" TEXT NOT NULL,
    "occurred_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "supplier_entries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "stock_lots_stock_id_idx" ON "stock_lots"("stock_id");

-- CreateIndex
CREATE UNIQUE INDEX "stock_lots_receipt_line_id_stock_id_key" ON "stock_lots"("receipt_line_id", "stock_id");

-- CreateIndex
CREATE UNIQUE INDEX "receipts_reference_key" ON "receipts"("reference");

-- CreateIndex
CREATE INDEX "receipts_purchase_id_idx" ON "receipts"("purchase_id");

-- CreateIndex
CREATE INDEX "receipts_warehouse_id_idx" ON "receipts"("warehouse_id");

-- CreateIndex
CREATE INDEX "receipts_staff_id_idx" ON "receipts"("staff_id");

-- CreateIndex
CREATE INDEX "receipt_lines_line_id_idx" ON "receipt_lines"("line_id");

-- CreateIndex
CREATE UNIQUE INDEX "receipt_lines_receipt_id_line_id_key" ON "receipt_lines"("receipt_id", "line_id");

-- CreateIndex
CREATE UNIQUE INDEX "supplier_entries_event_key_key" ON "supplier_entries"("event_key");

-- CreateIndex
CREATE INDEX "supplier_entries_receipt_id_idx" ON "supplier_entries"("receipt_id");

-- CreateIndex
CREATE INDEX "supplier_entries_actor_id_idx" ON "supplier_entries"("actor_id");

-- CreateIndex
CREATE UNIQUE INDEX "supplier_entries_supplier_id_kind_reference_key" ON "supplier_entries"("supplier_id", "kind", "reference");

-- AddForeignKey
ALTER TABLE "stock_lots" ADD CONSTRAINT "stock_lots_receipt_line_id_fkey" FOREIGN KEY ("receipt_line_id") REFERENCES "receipt_lines"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "stock_lots" ADD CONSTRAINT "stock_lots_stock_id_fkey" FOREIGN KEY ("stock_id") REFERENCES "stock"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "receipts" ADD CONSTRAINT "receipts_purchase_id_fkey" FOREIGN KEY ("purchase_id") REFERENCES "purchases"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "receipts" ADD CONSTRAINT "receipts_warehouse_id_fkey" FOREIGN KEY ("warehouse_id") REFERENCES "warehouses"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "receipts" ADD CONSTRAINT "receipts_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "receipt_lines" ADD CONSTRAINT "receipt_lines_receipt_id_fkey" FOREIGN KEY ("receipt_id") REFERENCES "receipts"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "receipt_lines" ADD CONSTRAINT "receipt_lines_line_id_fkey" FOREIGN KEY ("line_id") REFERENCES "purchase_lines"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "supplier_entries" ADD CONSTRAINT "supplier_entries_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "supplier_entries" ADD CONSTRAINT "supplier_entries_receipt_id_fkey" FOREIGN KEY ("receipt_id") REFERENCES "receipts"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "supplier_entries" ADD CONSTRAINT "supplier_entries_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "receipt_lines" ADD CONSTRAINT "receipt_lines_valid_amounts" CHECK ("quantity" > 0 AND "unit_cost" >= 0);

ALTER TABLE "stock_lots" ADD CONSTRAINT "stock_lots_valid_amounts" CHECK ("unit_cost" >= 0 AND "sellable_qty" >= 0 AND "quarantine_qty" >= 0 AND "damaged_qty" >= 0);

ALTER TABLE "supplier_entries" ADD CONSTRAINT "supplier_entries_valid_amount" CHECK ("amount" >= 0);
