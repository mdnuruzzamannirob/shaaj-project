INSERT INTO "financial_events" ("id", "kind", "amount", "direction", "event_key", "recognized_at")
SELECT gen_random_uuid(), 'settlement_fee', s.fee, 'debit', 'settlement:' || s.id || ':fee', s.settled_at
FROM "settlements" s
JOIN "payments" p ON p.id = s.payment_id
WHERE s.fee > 0 AND p.provider IN ('bkash', 'sslcommerz') AND p.currency = 'BDT'
  AND p.verified_at IS NOT NULL AND p.transaction_reference IS NOT NULL AND p.collected_at IS NOT NULL
UNION ALL
SELECT gen_random_uuid(), 'settlement_fee', l.fee, 'debit', 'cod-batch-line:' || l.id || ':fee',
  (b.statement_date AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Dhaka'
FROM "cod_batch_lines" l
JOIN "cod_batches" b ON b.id = l.batch_id
JOIN "payments" p ON p.id = l.payment_id
WHERE l.fee > 0 AND l.status = 'matched' AND l.matched_at IS NOT NULL AND l.shipment_id IS NOT NULL
  AND p.provider = 'cod' AND p.currency = 'BDT' AND p.collected_at IS NOT NULL
ON CONFLICT ("event_key") DO NOTHING;
