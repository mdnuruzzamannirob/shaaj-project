import type { Prisma } from "../../../generated/prisma/client.ts";
import { ProcurementWriteError } from "../../procurement/procurement-write.ts";

type Conditions = { sellable: number; quarantine: number; damaged: number };
type LockedLot = Conditions & {
  id: string;
  stockId: string;
  unitCost: bigint;
  receiptLineId: string;
  receiptId: string;
  supplierId: string;
};

export async function lockActiveLots(transaction: Prisma.TransactionClient, ids: string[]) {
  const lotIds = [...new Set(ids)];
  const sources = await transaction.stockLot.findMany({
    where: { id: { in: lotIds } },
    select: { stockId: true, stock: { select: { warehouseId: true } } },
  });
  if (sources.length !== lotIds.length) throw new ProcurementWriteError(404);
  const warehouseIds = [...new Set(sources.map(({ stock }) => stock.warehouseId))];
  const stockIds = [...new Set(sources.map(({ stockId }) => stockId))];
  const warehouses = await transaction.$queryRaw<{ id: string }[]>`
    SELECT id FROM warehouses WHERE id = ANY(${warehouseIds}::uuid[]) AND active ORDER BY id FOR SHARE
  `;
  if (warehouses.length !== warehouseIds.length) throw new ProcurementWriteError(409);
  const stocks = await transaction.$queryRaw<{ id: string; onHand: number; reserved: number }[]>`
    SELECT id, on_hand AS "onHand", reserved FROM stock
    WHERE id = ANY(${stockIds}::uuid[]) ORDER BY id FOR UPDATE
  `;
  const lots = await transaction.$queryRaw<LockedLot[]>`
    SELECT l.id, l.stock_id AS "stockId", l.quarantine_qty AS quarantine, l.damaged_qty AS damaged,
           l.sellable_qty AS sellable, l.unit_cost AS "unitCost", l.receipt_line_id AS "receiptLineId",
           r.id AS "receiptId", p.supplier_id AS "supplierId"
    FROM stock_lots AS l
    JOIN receipt_lines AS rl ON rl.id = l.receipt_line_id
    JOIN receipts AS r ON r.id = rl.receipt_id
    JOIN purchases AS p ON p.id = r.purchase_id
    WHERE l.id = ANY(${lotIds}::uuid[]) ORDER BY l.id FOR UPDATE OF l
  `;
  if (stocks.length !== stockIds.length || lots.length !== lotIds.length) throw new ProcurementWriteError(404);
  return { lots: new Map(lots.map((lot) => [lot.id, lot])), stocks: new Map(stocks.map((stock) => [stock.id, stock])) };
}

export async function lockActiveLot(transaction: Prisma.TransactionClient, lotId: string) {
  const { lots, stocks } = await lockActiveLots(transaction, [lotId]);
  const lot = lots.get(lotId);
  const stock = lot && stocks.get(lot.stockId);
  if (!lot || !stock) throw new ProcurementWriteError(404);
  return { ...lot, onHand: stock.onHand, reserved: stock.reserved };
}

export async function approvedReturnClaims(transaction: Prisma.TransactionClient, lotIds: string[]) {
  const rows = await transaction.purchaseReturnLine.groupBy({
    by: ["lotId", "condition"],
    where: { lotId: { in: lotIds }, purchaseReturn: { status: "approved" } },
    _sum: { quantity: true },
  });
  const claims = new Map<string, Conditions>();
  for (const row of rows) {
    const current = claims.get(row.lotId) ?? { sellable: 0, quarantine: 0, damaged: 0 };
    if (row.condition === "sellable" || row.condition === "quarantine" || row.condition === "damaged") {
      current[row.condition] = row._sum.quantity ?? 0;
    }
    claims.set(row.lotId, current);
  }
  return claims;
}

export async function selectFifoSellableLots(
  transaction: Prisma.TransactionClient, stockId: string, quantity: number,
) {
  // Callers hold the stock balance lock before selecting or changing its lots.
  const lots = await transaction.stockLot.findMany({
    where: { stockId, sellableQty: { gt: 0 } },
    orderBy: [{ receivedAt: "asc" }, { id: "asc" }],
  });
  const claims = await approvedReturnClaims(transaction, lots.map(({ id }) => id));
  const allocations: { lot: typeof lots[number]; quantity: number }[] = [];
  let remaining = quantity;
  for (const lot of lots) {
    if (remaining === 0) break;
    const units = Math.min(remaining, lot.sellableQty - (claims.get(lot.id)?.sellable ?? 0));
    if (units <= 0) continue;
    allocations.push({ lot, quantity: units });
    remaining -= units;
  }
  if (remaining > 0) throw new ProcurementWriteError(409);
  return allocations;
}
