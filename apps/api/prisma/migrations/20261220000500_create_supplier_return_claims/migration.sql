BEGIN;

-- CreateTable
CREATE TABLE "purchase_returns" (
    "id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "supplier_id" UUID NOT NULL,
    "reference" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "decision_reason" TEXT,
    "approved_by" UUID,
    "completed_at" TIMESTAMPTZ,

    CONSTRAINT "purchase_returns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "purchase_return_lines" (
    "id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "purchase_return_id" UUID NOT NULL,
    "lot_id" UUID NOT NULL,
    "condition" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "credit" BIGINT NOT NULL,

    CONSTRAINT "purchase_return_lines_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "purchase_returns_reference_key" ON "purchase_returns"("reference");

-- CreateIndex
CREATE INDEX "purchase_returns_supplier_id_idx" ON "purchase_returns"("supplier_id");

-- CreateIndex
CREATE INDEX "purchase_returns_approved_by_idx" ON "purchase_returns"("approved_by");

-- CreateIndex
CREATE INDEX "purchase_returns_status_created_at_id_idx" ON "purchase_returns"("status", "created_at", "id");

-- CreateIndex
CREATE INDEX "purchase_return_lines_lot_id_idx" ON "purchase_return_lines"("lot_id");

-- CreateIndex
CREATE UNIQUE INDEX "purchase_return_lines_purchase_return_id_lot_id_condition_key" ON "purchase_return_lines"("purchase_return_id", "lot_id", "condition");

-- AddForeignKey
ALTER TABLE "purchase_returns" ADD CONSTRAINT "purchase_returns_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "purchase_returns" ADD CONSTRAINT "purchase_returns_approved_by_fkey" FOREIGN KEY ("approved_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "purchase_return_lines" ADD CONSTRAINT "purchase_return_lines_purchase_return_id_fkey" FOREIGN KEY ("purchase_return_id") REFERENCES "purchase_returns"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "purchase_return_lines" ADD CONSTRAINT "purchase_return_lines_lot_id_fkey" FOREIGN KEY ("lot_id") REFERENCES "stock_lots"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "purchase_return_lines" ADD CONSTRAINT "purchase_return_lines_valid_counts" CHECK (
    "quantity" > 0 AND "credit" >= 0 AND "condition" IN ('sellable', 'quarantine', 'damaged')
);

COMMIT;
