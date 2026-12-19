import type { PrismaClient } from "../../../generated/prisma/client.ts";

type ValuationRow = {
  warehouseId: string;
  sellable: string;
  quarantine: string;
  damaged: string;
  inTransit: string;
  asOf: Date;
};

function safeAmount(value: bigint): number {
  const result = Number(value);
  if (!Number.isSafeInteger(result)) throw new RangeError("Inventory valuation exceeds safe integer range");
  return result;
}

export async function inventoryValuation(prisma: PrismaClient) {
  // One statement gives lot balances and shipment issues the same MVCC snapshot.
  const rows = await prisma.$queryRaw<ValuationRow[]>`
    WITH balances AS (
      SELECT s.warehouse_id,
        l.sellable_qty::numeric * l.unit_cost AS sellable,
        l.quarantine_qty::numeric * l.unit_cost AS quarantine,
        l.damaged_qty::numeric * l.unit_cost AS damaged, 0::numeric AS in_transit
      FROM stock_lots l JOIN stock s ON s.id = l.stock_id
      UNION ALL
      SELECT s.warehouse_id, 0, 0, 0, i.quantity::numeric * i.unit_cost
      FROM cost_issues i
      JOIN stock_lots l ON l.id = i.lot_id
      JOIN stock s ON s.id = l.stock_id
      JOIN shipments sh ON sh.id = i.shipment_id
      WHERE sh.status NOT IN ('delivered', 'returned', 'lost')
    )
    SELECT w.id AS "warehouseId", COALESCE(SUM(b.sellable), 0)::text AS sellable,
      COALESCE(SUM(b.quarantine), 0)::text AS quarantine,
      COALESCE(SUM(b.damaged), 0)::text AS damaged,
      COALESCE(SUM(b.in_transit), 0)::text AS "inTransit", statement_timestamp() AS "asOf"
    FROM warehouses w LEFT JOIN balances b ON b.warehouse_id = w.id
    GROUP BY w.id ORDER BY w.id
  `;
  const totals = { sellable: 0n, quarantine: 0n, damaged: 0n, inTransit: 0n };
  const warehouses = rows.map((row) => {
    const amounts = {
      sellable: BigInt(row.sellable), quarantine: BigInt(row.quarantine),
      damaged: BigInt(row.damaged), inTransit: BigInt(row.inTransit),
    };
    for (const key of Object.keys(totals) as (keyof typeof totals)[]) totals[key] += amounts[key];
    return { warehouseId: row.warehouseId, ...Object.fromEntries(
      Object.entries(amounts).map(([key, value]) => [key, safeAmount(value)]),
    ), total: safeAmount(Object.values(amounts).reduce((sum, value) => sum + value, 0n)) };
  });
  return {
    ...Object.fromEntries(Object.entries(totals).map(([key, value]) => [key, safeAmount(value)])),
    total: safeAmount(Object.values(totals).reduce((sum, value) => sum + value, 0n)),
    asOf: rows[0]?.asOf ?? new Date(), warehouses,
  };
}
