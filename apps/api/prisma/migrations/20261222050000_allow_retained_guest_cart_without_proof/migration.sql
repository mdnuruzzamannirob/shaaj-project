BEGIN;
ALTER TABLE "carts" DROP CONSTRAINT "carts_one_owner";
ALTER TABLE "carts" ADD CONSTRAINT "carts_one_owner" CHECK (
  ("customer_id" IS NULL AND "guest_expires_at" IS NOT NULL)
  OR ("customer_id" IS NOT NULL AND "guest_hash" IS NULL AND "guest_expires_at" IS NULL)
);
COMMIT;
