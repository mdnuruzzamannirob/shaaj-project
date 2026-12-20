BEGIN;
CREATE TABLE "wishlist" (
  "id" UUID PRIMARY KEY,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "customer_id" UUID NOT NULL REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  "product_id" UUID NOT NULL REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE UNIQUE INDEX "wishlist_customer_id_product_id_key" ON "wishlist"("customer_id", "product_id");
CREATE INDEX "wishlist_customer_id_idx" ON "wishlist"("customer_id");
CREATE INDEX "wishlist_product_id_idx" ON "wishlist"("product_id");
COMMIT;
