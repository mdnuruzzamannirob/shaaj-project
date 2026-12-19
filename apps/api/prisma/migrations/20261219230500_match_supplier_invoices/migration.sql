BEGIN;

-- CreateTable
CREATE TABLE "supplier_invoices" (
    "id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "supplier_id" UUID NOT NULL,
    "reference" TEXT NOT NULL,
    "total" BIGINT NOT NULL,
    "status" TEXT NOT NULL,
    "invoiced_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "supplier_invoices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "supplier_invoice_receipts" (
    "id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "invoice_id" UUID NOT NULL,
    "receipt_id" UUID NOT NULL,
    "amount" BIGINT NOT NULL,

    CONSTRAINT "supplier_invoice_receipts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "supplier_invoices_invoiced_at_id_idx" ON "supplier_invoices"("invoiced_at", "id");

-- CreateIndex
CREATE UNIQUE INDEX "supplier_invoices_supplier_id_reference_key" ON "supplier_invoices"("supplier_id", "reference");

-- CreateIndex
CREATE UNIQUE INDEX "supplier_invoice_receipts_receipt_id_key" ON "supplier_invoice_receipts"("receipt_id");

-- CreateIndex
CREATE INDEX "supplier_invoice_receipts_invoice_id_idx" ON "supplier_invoice_receipts"("invoice_id");

-- AddForeignKey
ALTER TABLE "supplier_invoices" ADD CONSTRAINT "supplier_invoices_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "supplier_invoice_receipts" ADD CONSTRAINT "supplier_invoice_receipts_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "supplier_invoices"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "supplier_invoice_receipts" ADD CONSTRAINT "supplier_invoice_receipts_receipt_id_fkey" FOREIGN KEY ("receipt_id") REFERENCES "receipts"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "supplier_invoices" ADD CONSTRAINT "supplier_invoices_valid_total" CHECK ("total" >= 0);

ALTER TABLE "supplier_invoice_receipts" ADD CONSTRAINT "supplier_invoice_receipts_valid_amount" CHECK ("amount" >= 0);

CREATE UNIQUE INDEX "supplier_entries_one_receipt_liability" ON "supplier_entries" ("receipt_id")
WHERE "kind" = 'receipt' AND "receipt_id" IS NOT NULL;

COMMIT;
