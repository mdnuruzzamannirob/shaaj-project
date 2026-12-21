CREATE TABLE "settlements" (
    "id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "payment_id" UUID NOT NULL,
    "reference" TEXT NOT NULL,
    "gross" BIGINT NOT NULL,
    "fee" BIGINT NOT NULL,
    "net" BIGINT NOT NULL,
    "settled_at" TIMESTAMPTZ NOT NULL,
    CONSTRAINT "settlements_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "settlements_amounts_check" CHECK ("gross" > 0 AND "fee" >= 0 AND "net" >= 0 AND "gross" = "fee" + "net"),
    CONSTRAINT "settlements_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "payments"("id") ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE UNIQUE INDEX "settlements_payment_id_key" ON "settlements"("payment_id");
CREATE INDEX "settlements_settled_at_id_idx" ON "settlements"("settled_at", "id");
