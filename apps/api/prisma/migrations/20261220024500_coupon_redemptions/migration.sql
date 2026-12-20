BEGIN;
CREATE TABLE "redemptions" (
  "id" UUID PRIMARY KEY,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "coupon_id" UUID NOT NULL REFERENCES "coupons"("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  "order_id" UUID NOT NULL UNIQUE REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  "status" TEXT NOT NULL CHECK ("status" IN ('committed', 'released'))
);
CREATE INDEX "redemptions_coupon_id_idx" ON "redemptions"("coupon_id");
COMMIT;
