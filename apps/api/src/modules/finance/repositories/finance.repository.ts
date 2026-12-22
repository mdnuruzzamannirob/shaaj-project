import type { PrismaClient } from "../../../generated/prisma/client.ts";

export function readProfitTotals(prisma: PrismaClient, from: string, to: string) {
  return prisma.$queryRaw<{ kind: string; amount: string }[]>`
    SELECT kind, SUM(CASE direction WHEN 'debit' THEN amount ELSE -amount END)::text AS amount
    FROM financial_events
    WHERE recognized_at >= ${from}::date::timestamp AT TIME ZONE 'Asia/Dhaka'
      AND recognized_at < (${to}::date + 1)::timestamp AT TIME ZONE 'Asia/Dhaka'
      AND direction IN ('debit', 'credit')
    GROUP BY kind
  `;
}

export function readCogsRows(prisma: PrismaClient, from: string, to: string) {
  return prisma.$queryRaw<{ sku: string | null; deliveredUnits: string; returnedSellableUnits: string; netCogs: string }[]>`
    WITH period AS (
      SELECT ${from}::date::timestamp AT TIME ZONE 'Asia/Dhaka' AS start_at,
        (${to}::date + 1)::timestamp AT TIME ZONE 'Asia/Dhaka' AS end_at
    ), postings AS (
      SELECT recognized_at, event_key, kind, amount
      FROM financial_events, period
      WHERE kind IN ('cogs', 'cogs_reversal')
        AND recognized_at >= start_at AND recognized_at < end_at
    ), movements AS (
      SELECT i.order_line_id, i.quantity AS delivered_units, 0 AS returned_sellable_units,
        0::bigint AS net_cogs
      FROM cost_issues i
      JOIN shipments sh ON sh.id = i.shipment_id
      CROSS JOIN period
      WHERE sh.delivered_at >= start_at AND sh.delivered_at < end_at
      UNION ALL
      SELECT i.order_line_id, 0, 0, e.amount
      FROM postings e JOIN cost_issues i ON e.event_key = 'cost-issue:' || i.id || ':cogs'
      WHERE e.kind = 'cogs'
      UNION ALL
      SELECT i.order_line_id, 0, r.sellable, -e.amount
      FROM postings e
      JOIN return_cost_links r ON e.event_key = 'cost-issue:' || r.cost_issue_id || ':recovery:' || r.return_id
      JOIN cost_issues i ON i.id = r.cost_issue_id
      WHERE e.kind = 'cogs_reversal'
    )
    SELECT ol.sku, SUM(m.delivered_units)::text AS "deliveredUnits",
      SUM(m.returned_sellable_units)::text AS "returnedSellableUnits",
      SUM(m.net_cogs)::text AS "netCogs"
    FROM movements m JOIN order_lines ol ON ol.id = m.order_line_id
    GROUP BY ol.sku ORDER BY ol.sku
  `;
}

export function readPostingSources(prisma: PrismaClient, from: string, to: string, page: number, limit: number) {
  return prisma.$queryRaw<{ id: string; eventKey: string; kind: string; direction: string; amount: bigint; recognizedAt: Date }[]>`
    SELECT id, event_key AS "eventKey", kind, direction, amount, recognized_at AS "recognizedAt"
    FROM financial_events
    WHERE recognized_at >= ${from}::date::timestamp AT TIME ZONE 'Asia/Dhaka'
      AND recognized_at < (${to}::date + 1)::timestamp AT TIME ZONE 'Asia/Dhaka'
    ORDER BY recognized_at DESC, id DESC
    LIMIT ${limit + 1} OFFSET ${(page - 1) * limit}
  `;
}

export function readExpenseCategoryTotals(prisma: PrismaClient, from: string, to: string) {
  return prisma.$queryRaw<{ categoryId: string; name: string; netPosted: string }[]>`
    SELECT c.id AS "categoryId", c.name,
      SUM(CASE f.direction WHEN 'debit' THEN f.amount ELSE -f.amount END)::text AS "netPosted"
    FROM financial_events f
    JOIN expenses e ON e.id = f.expense_id
    JOIN expense_categories c ON c.id = e.category_id
    WHERE f.kind IN ('expense', 'expense_reversal')
      AND f.direction IN ('debit', 'credit')
      AND f.recognized_at >= ${from}::date::timestamp AT TIME ZONE 'Asia/Dhaka'
      AND f.recognized_at < (${to}::date + 1)::timestamp AT TIME ZONE 'Asia/Dhaka'
    GROUP BY c.id, c.name
    ORDER BY c.normalized_name, c.id
  `;
}
