CREATE TABLE "abandoned_carts" (
  "id" UUID NOT NULL, "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "cart_id" UUID NOT NULL, "activity_at" TIMESTAMPTZ NOT NULL,
  "status" TEXT NOT NULL, "detected_at" TIMESTAMPTZ NOT NULL,
  "reminder_state" TEXT NOT NULL DEFAULT 'not_queued', "recovery_digest" TEXT,
  "expires_at" TIMESTAMPTZ, "reminded_at" TIMESTAMPTZ, "recovered_at" TIMESTAMPTZ,
  CONSTRAINT "abandoned_carts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "abandoned_carts_cart_id_fkey" FOREIGN KEY ("cart_id") REFERENCES "carts"("id") ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE UNIQUE INDEX "abandoned_carts_cart_id_activity_at_key" ON "abandoned_carts"("cart_id", "activity_at");
CREATE UNIQUE INDEX "abandoned_carts_recovery_digest_key" ON "abandoned_carts"("recovery_digest");
CREATE INDEX "abandoned_carts_status_detected_at_id_idx" ON "abandoned_carts"("status", "detected_at", "id");
CREATE INDEX "carts_status_last_activity_at_id_idx" ON "carts"("status", "last_activity_at", "id");
