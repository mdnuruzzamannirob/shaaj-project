BEGIN;

ALTER TABLE "supplier_entries"
    ADD COLUMN "evidence_ref" TEXT,
    ADD CONSTRAINT "supplier_payments_require_evidence" CHECK (
        "kind" <> 'payment' OR ("evidence_ref" IS NOT NULL AND btrim("evidence_ref") <> '')
    );

CREATE TABLE "supplier_payment_allocations" (
    "id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "payment_entry_id" UUID NOT NULL,
    "receipt_entry_id" UUID NOT NULL,
    "amount" BIGINT NOT NULL,

    CONSTRAINT "supplier_payment_allocations_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "supplier_payment_allocation_positive" CHECK ("amount" > 0)
);

CREATE UNIQUE INDEX "supplier_payment_allocations_payment_entry_id_receipt_entry_id_key"
    ON "supplier_payment_allocations"("payment_entry_id", "receipt_entry_id");
CREATE INDEX "supplier_payment_allocations_receipt_entry_id_idx" ON "supplier_payment_allocations"("receipt_entry_id");

ALTER TABLE "supplier_payment_allocations" ADD CONSTRAINT "supplier_payment_allocations_payment_entry_id_fkey"
    FOREIGN KEY ("payment_entry_id") REFERENCES "supplier_entries"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "supplier_payment_allocations" ADD CONSTRAINT "supplier_payment_allocations_receipt_entry_id_fkey"
    FOREIGN KEY ("receipt_entry_id") REFERENCES "supplier_entries"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

COMMIT;
