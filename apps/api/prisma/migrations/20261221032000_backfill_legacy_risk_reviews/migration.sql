-- Preserve historical risk state and add review evidence for active legacy orders.
UPDATE "orders" SET "risk_status" = 'pending'
WHERE "risk_status" IS NULL AND "status" IN ('awaiting_payment', 'confirmed', 'packed');

INSERT INTO "risk_reviews" ("id", "order_id", "status", "hits", "reason")
SELECT gen_random_uuid(), o."id", o."risk_status", '{"legacy":true}'::jsonb,
       'Historical order requires explicit risk review evidence'
FROM "orders" o
WHERE o."status" IN ('awaiting_payment', 'confirmed', 'packed')
  AND NOT EXISTS (SELECT 1 FROM "risk_reviews" r WHERE r."order_id" = o."id");
