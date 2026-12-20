BEGIN;
ALTER TABLE "orders"
  ADD COLUMN "quote_id" UUID UNIQUE REFERENCES "quotes"("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD COLUMN "customer_id" UUID REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD COLUMN "guest_hash" TEXT,
  ADD COLUMN "payment_method" TEXT,
  ADD COLUMN "address" JSONB,
  ADD COLUMN "subtotal" BIGINT CHECK ("subtotal" >= 0),
  ADD COLUMN "discount" BIGINT CHECK ("discount" >= 0),
  ADD COLUMN "tax" BIGINT CHECK ("tax" >= 0),
  ADD COLUMN "shipping" BIGINT CHECK ("shipping" >= 0),
  ADD COLUMN "total" BIGINT CHECK ("total" >= 0),
  ADD COLUMN "risk_status" TEXT,
  ADD CONSTRAINT "orders_checkout_snapshot" CHECK (
    "quote_id" IS NULL OR (
      num_nonnulls("customer_id", "guest_hash") = 1
      AND "payment_method" IS NOT NULL AND "address" IS NOT NULL AND "risk_status" IS NOT NULL
      AND "subtotal" IS NOT NULL AND "discount" IS NOT NULL AND "tax" IS NOT NULL
      AND "shipping" IS NOT NULL AND "total" IS NOT NULL
      AND "discount" <= "subtotal" AND "total" = "subtotal" - "discount" + "tax" + "shipping"
    )
  );
CREATE INDEX "orders_customer_id_idx" ON "orders"("customer_id");
ALTER TABLE "order_lines"
  ADD COLUMN "sku" TEXT,
  ADD COLUMN "name" TEXT,
  ADD COLUMN "options" JSONB,
  ADD COLUMN "unit_price" BIGINT CHECK ("unit_price" >= 0),
  ADD COLUMN "discount" BIGINT CHECK ("discount" >= 0),
  ADD COLUMN "tax" BIGINT CHECK ("tax" >= 0);
COMMIT;
