ALTER TABLE "payments"
    ADD COLUMN "callback_proof" TEXT,
    ADD COLUMN "execution_started_at" TIMESTAMPTZ,
    ADD COLUMN "transaction_reference" TEXT,
    ADD COLUMN "review_reason" TEXT;

CREATE UNIQUE INDEX "payments_provider_transaction_reference_key"
    ON "payments" ("provider", "transaction_reference");
