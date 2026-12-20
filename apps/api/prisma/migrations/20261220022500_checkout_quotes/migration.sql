BEGIN;
CREATE TABLE "quotes" (
  "id" UUID PRIMARY KEY,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "cart_id" UUID NOT NULL REFERENCES "carts"("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  "method_id" UUID NOT NULL REFERENCES "shipping_methods"("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  "coupon_id" UUID REFERENCES "coupons"("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  "address" JSONB NOT NULL,
  "breakdown" JSONB NOT NULL,
  "total" BIGINT NOT NULL CHECK ("total" >= 0),
  "expires_at" TIMESTAMPTZ NOT NULL
);
CREATE INDEX "quotes_cart_id_idx" ON "quotes"("cart_id");
CREATE INDEX "quotes_method_id_idx" ON "quotes"("method_id");
CREATE INDEX "quotes_coupon_id_idx" ON "quotes"("coupon_id");
COMMIT;
