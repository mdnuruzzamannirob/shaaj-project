BEGIN;
CREATE TABLE "carts" (
  "id" UUID PRIMARY KEY,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "customer_id" UUID REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  "guest_hash" TEXT UNIQUE,
  "guest_expires_at" TIMESTAMPTZ,
  "status" TEXT NOT NULL,
  "last_activity_at" TIMESTAMPTZ NOT NULL,
  CONSTRAINT "carts_one_owner" CHECK (("customer_id" IS NULL AND "guest_hash" IS NOT NULL AND "guest_expires_at" IS NOT NULL) OR ("customer_id" IS NOT NULL AND "guest_hash" IS NULL AND "guest_expires_at" IS NULL))
);
CREATE INDEX "carts_customer_id_idx" ON "carts"("customer_id");
CREATE UNIQUE INDEX "carts_one_open_per_customer" ON "carts"("customer_id") WHERE "customer_id" IS NOT NULL AND "status" = 'open';
CREATE TABLE "cart_lines" (
  "id" UUID PRIMARY KEY,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "cart_id" UUID NOT NULL REFERENCES "carts"("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  "variant_id" UUID NOT NULL REFERENCES "variants"("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  "quantity" INTEGER NOT NULL CHECK ("quantity" > 0 AND "quantity" <= 999),
  UNIQUE ("cart_id", "variant_id")
);
CREATE INDEX "cart_lines_variant_id_idx" ON "cart_lines"("variant_id");
COMMIT;
