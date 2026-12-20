BEGIN;

CREATE TABLE "payments" (
    "id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "order_id" UUID NOT NULL REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
    "provider" TEXT NOT NULL,
    "reference" TEXT,
    "amount" BIGINT NOT NULL CHECK ("amount" >= 0),
    "currency" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "verified_at" TIMESTAMPTZ,
    "collected_at" TIMESTAMPTZ,
    CONSTRAINT "payments_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "payments_cod_identity" CHECK (
        "provider" <> 'cod' OR ("reference" IS NOT NULL AND "reference" = "order_id"::text AND "currency" = 'BDT')
    )
);

CREATE UNIQUE INDEX "payments_provider_reference_key" ON "payments"("provider", "reference");
CREATE INDEX "payments_order_id_idx" ON "payments"("order_id");

-- Historical order and shipment states do not establish proof of collection.
INSERT INTO "payments" ("id", "created_at", "order_id", "provider", "reference", "amount", "currency", "status")
SELECT gen_random_uuid(), "created_at", "id", 'cod', "id"::text, "total", 'BDT',
       CASE WHEN "status" IN ('cancelled', 'expired', 'returned', 'lost') THEN 'void' ELSE 'pending' END
FROM "orders"
WHERE "quote_id" IS NOT NULL AND "payment_method" = 'cod';

COMMIT;
