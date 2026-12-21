import { Prisma, type PrismaClient } from "../../generated/prisma/client.ts";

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

export function insertVisit(prisma: PrismaClient, visitKey: string) {
  return prisma.visit.createMany({ data: { visitKey }, skipDuplicates: true });
}

export function linkVisitToOrder(tx: Prisma.TransactionClient, visitKey: string, orderId: string) {
  return tx.visit.updateMany({ where: { visitKey, orderId: null }, data: { orderId } });
}

type ConversionRow = { day: string | null; visits: bigint; converted: bigint };

export function readConversionRows(prisma: PrismaClient, from: string, to: string) {
  return prisma.$queryRaw<ConversionRow[]>`
    WITH visits_by_day AS (
      SELECT (created_at AT TIME ZONE 'Asia/Dhaka')::date AS day, order_id
      FROM visits
      WHERE created_at >= ${from}::date::timestamp AT TIME ZONE 'Asia/Dhaka'
        AND created_at < (${to}::date + 1)::timestamp AT TIME ZONE 'Asia/Dhaka'
    )
    SELECT to_char(day::timestamp, 'YYYY-MM-DD') AS day, count(*) AS visits, count(order_id) AS converted
    FROM visits_by_day
    GROUP BY GROUPING SETS ((day), ())
    ORDER BY day NULLS FIRST
  `;
}

const reportableOrderStatuses = Prisma.join(["confirmed", "packed", "dispatched", "delivered"]);

type SellerRow = { productId: string; slug: string; units: bigint };

export function readTopSellers(prisma: PrismaClient, from: string, to: string) {
  return prisma.$queryRaw<SellerRow[]>`
    SELECT p.id AS "productId", p.slug, sum(l.quantity) AS units
    FROM orders o
    JOIN order_lines l ON l.order_id = o.id
    JOIN variants v ON v.id = l.variant_id
    JOIN products p ON p.id = v.product_id
    WHERE o.status IN (${reportableOrderStatuses})
      AND o.created_at >= ${from}::date::timestamp AT TIME ZONE 'Asia/Dhaka'
      AND o.created_at < (${to}::date + 1)::timestamp AT TIME ZONE 'Asia/Dhaka'
    GROUP BY p.id
    ORDER BY units DESC, p.id
    LIMIT 10
  `;
}

type CustomerActivityRow = { day: string | null; buyers: bigint; repeatOrders: bigint };

export function readCustomerActivity(prisma: PrismaClient, from: string, to: string) {
  return prisma.$queryRaw<CustomerActivityRow[]>`
    WITH activity AS (
      SELECT (o.created_at AT TIME ZONE 'Asia/Dhaka')::date AS day, o.customer_id,
        EXISTS (
          SELECT 1 FROM orders prior
          WHERE prior.customer_id = o.customer_id
            AND prior.status IN (${reportableOrderStatuses})
            AND (prior.created_at, prior.id) < (o.created_at, o.id)
        ) AS repeat_order
      FROM orders o
      WHERE o.customer_id IS NOT NULL
        AND o.status IN (${reportableOrderStatuses})
        AND o.created_at >= ${from}::date::timestamp AT TIME ZONE 'Asia/Dhaka'
        AND o.created_at < (${to}::date + 1)::timestamp AT TIME ZONE 'Asia/Dhaka'
    )
    SELECT to_char(day::timestamp, 'YYYY-MM-DD') AS day, count(DISTINCT customer_id) AS buyers,
      count(*) FILTER (WHERE repeat_order) AS "repeatOrders"
    FROM activity
    GROUP BY GROUPING SETS ((day), ())
    ORDER BY day NULLS FIRST
  `;
}
