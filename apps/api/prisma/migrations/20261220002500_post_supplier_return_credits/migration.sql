BEGIN;

ALTER TABLE "purchase_returns"
    ADD COLUMN "handover_reference" TEXT,
    ADD COLUMN "completion_reason" TEXT,
    ADD CONSTRAINT "purchase_returns_require_handover" CHECK (
        "status" <> 'completed' OR ("handover_reference" IS NOT NULL AND btrim("handover_reference") <> ''
            AND "completion_reason" IS NOT NULL AND btrim("completion_reason") <> '' AND "completed_at" IS NOT NULL)
    );

ALTER TABLE "supplier_entries"
    ADD COLUMN "purchase_return_id" UUID,
    ADD CONSTRAINT "supplier_entries_purchase_return_id_fkey"
        FOREIGN KEY ("purchase_return_id") REFERENCES "purchase_returns"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

CREATE UNIQUE INDEX "supplier_entries_purchase_return_id_receipt_id_key"
    ON "supplier_entries"("purchase_return_id", "receipt_id");

COMMIT;
