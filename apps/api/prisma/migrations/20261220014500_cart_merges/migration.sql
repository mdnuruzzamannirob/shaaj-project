BEGIN;
ALTER TABLE "cart_lines" DROP CONSTRAINT "cart_lines_quantity_check";
ALTER TABLE "cart_lines" ADD CONSTRAINT "cart_lines_quantity_check" CHECK ("quantity" > 0);
CREATE TABLE "cart_merges" (
  "id" UUID PRIMARY KEY,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "guest_cart_id" UUID NOT NULL UNIQUE REFERENCES "carts"("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  "customer_id" UUID NOT NULL REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE INDEX "cart_merges_customer_id_idx" ON "cart_merges"("customer_id");
COMMIT;
