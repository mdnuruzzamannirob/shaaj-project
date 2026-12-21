CREATE TABLE "refunds" (
  "id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "payment_id" UUID NOT NULL REFERENCES "payments"("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  "return_id" UUID REFERENCES "returns"("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  "provider" TEXT NOT NULL,
  "amount" BIGINT NOT NULL CHECK ("amount" > 0),
  "status" TEXT NOT NULL,
  "reference" TEXT,
  "reason" TEXT NOT NULL,
  "decision_reason" TEXT,
  "merchandise_credit" BIGINT NOT NULL CHECK ("merchandise_credit" >= 0),
  "shipping_credit" BIGINT NOT NULL CHECK ("shipping_credit" >= 0),
  "tax_credit" BIGINT NOT NULL CHECK ("tax_credit" >= 0),
  "completed_at" TIMESTAMPTZ,
  CONSTRAINT "refunds_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "refunds_amount_components" CHECK ("amount" = "merchandise_credit" + "shipping_credit" + "tax_credit")
);
CREATE UNIQUE INDEX "refunds_return_id_key" ON "refunds" ("return_id");
CREATE UNIQUE INDEX "refunds_provider_reference_key" ON "refunds" ("provider", "reference");
CREATE INDEX "refunds_payment_id_idx" ON "refunds" ("payment_id");
CREATE INDEX "refunds_status_created_at_id_idx" ON "refunds" ("status", "created_at", "id");
