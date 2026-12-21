import type { PrismaClient } from "../../generated/prisma/client.ts";

type ReceiptRow = { day: string | null; orders: string; gross: string; refunded: string };

export function readNetReceiptRows(prisma: PrismaClient, from: string, to: string) {
  return prisma.$queryRaw<ReceiptRow[]>`
    WITH bounds AS (
      SELECT ${from}::date::timestamp AT TIME ZONE 'Asia/Dhaka' AS start_at,
             (${to}::date + 1)::timestamp AT TIME ZONE 'Asia/Dhaka' AS end_at
    ), captured AS NOT MATERIALIZED (
      SELECT id, order_id, amount,
        CASE WHEN provider = 'cod' THEN collected_at ELSE verified_at END AS received_at
      FROM payments
      WHERE currency = 'BDT' AND status IN ('paid', 'partially_refunded', 'refunded')
        AND ((provider = 'cod' AND collected_at IS NOT NULL) OR
             (provider IN ('bkash', 'sslcommerz') AND verified_at IS NOT NULL AND transaction_reference IS NOT NULL))
    ), movements AS (
      SELECT (received_at AT TIME ZONE 'Asia/Dhaka')::date AS day, order_id,
        amount::numeric AS gross, 0::numeric AS refunded
      FROM captured CROSS JOIN bounds WHERE received_at >= start_at AND received_at < end_at
      UNION ALL
      SELECT (r.completed_at AT TIME ZONE 'Asia/Dhaka')::date, NULL::uuid,
        0::numeric, r.amount::numeric
      FROM refunds r JOIN captured p ON p.id = r.payment_id CROSS JOIN bounds
      WHERE r.status = 'refunded' AND r.reference IS NOT NULL
        AND r.completed_at >= start_at AND r.completed_at < end_at
    )
    SELECT to_char(day::timestamp, 'YYYY-MM-DD') AS day, count(DISTINCT order_id)::text AS orders,
      coalesce(sum(gross), 0)::text AS gross, coalesce(sum(refunded), 0)::text AS refunded
    FROM movements
    GROUP BY GROUPING SETS ((day), ())
    ORDER BY day NULLS FIRST
  `;
}
