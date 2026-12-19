-- CreateTable
CREATE TABLE "movements" (
    "id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "stock_id" UUID NOT NULL,
    "lot_id" UUID NOT NULL,
    "receipt_line_id" UUID NOT NULL,
    "staff_id" UUID NOT NULL,
    "operation_key" TEXT NOT NULL,
    "reference" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "delta" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "verified_count_ref" TEXT,
    "verified_count" INTEGER,

    CONSTRAINT "movements_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "movements_operation_key_key" ON "movements"("operation_key");

-- CreateIndex
CREATE INDEX "movements_stock_id_idx" ON "movements"("stock_id");

-- CreateIndex
CREATE INDEX "movements_receipt_line_id_idx" ON "movements"("receipt_line_id");

-- CreateIndex
CREATE INDEX "movements_staff_id_idx" ON "movements"("staff_id");

-- CreateIndex
CREATE INDEX "movements_reference_idx" ON "movements"("reference");

-- CreateIndex
CREATE UNIQUE INDEX "movements_lot_id_verified_count_ref_key" ON "movements"("lot_id", "verified_count_ref");

-- AddForeignKey
ALTER TABLE "movements" ADD CONSTRAINT "movements_stock_id_fkey" FOREIGN KEY ("stock_id") REFERENCES "stock"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "movements" ADD CONSTRAINT "movements_lot_id_fkey" FOREIGN KEY ("lot_id") REFERENCES "stock_lots"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "movements" ADD CONSTRAINT "movements_receipt_line_id_fkey" FOREIGN KEY ("receipt_line_id") REFERENCES "receipt_lines"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "movements" ADD CONSTRAINT "movements_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "movements" ADD CONSTRAINT "movements_valid_count_evidence" CHECK (
    "delta" <> 0 AND (
        ("verified_count_ref" IS NULL AND "verified_count" IS NULL AND ("kind" <> 'adjustment' OR "delta" < 0))
        OR ("verified_count_ref" IS NOT NULL AND "verified_count" IS NOT NULL AND "verified_count" >= 0 AND "kind" = 'adjustment' AND "delta" > 0)
    )
);
