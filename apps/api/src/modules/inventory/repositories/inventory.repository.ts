export async function lotBalances(transaction: Prisma.TransactionClient, stockIds: string[]) {
  const rows = await transaction.stockLot.groupBy({
    by: ["stockId"], where: { stockId: { in: stockIds } }, _sum: { quarantineQty: true, damagedQty: true },
  });
  return new Map(rows.map(({ stockId, _sum }) => [
    stockId, { quarantine: _sum.quarantineQty ?? 0, damaged: _sum.damagedQty ?? 0 },
  ]));
}
import { Prisma, type PrismaClient } from "../../../generated/prisma/client.ts";
import { ProcurementWriteError } from "../../procurement/procurement-write.ts";

type StockRow = { id: string; variantId: string; onHand: number; reserved: number };
export async function lockActiveStock(transaction: Prisma.TransactionClient, stockIds: string[]) {
  const stocks = await transaction.stock.findMany({
    where: { id: { in: stockIds } }, select: { warehouseId: true },
  });
  if (stocks.length !== stockIds.length) throw new ProcurementWriteError(404);
  const warehouseIds = [...new Set(stocks.map(({ warehouseId }) => warehouseId))];
  const uuidList = (ids: string[]) => Prisma.join(ids.map((id) => Prisma.sql`${id}::uuid`));
  const warehouses = await transaction.$queryRaw<{ id: string }[]>`
    SELECT id FROM warehouses WHERE id IN (${uuidList(warehouseIds)}) AND active ORDER BY id FOR SHARE
  `;
  if (warehouses.length !== warehouseIds.length) throw new ProcurementWriteError(409);
  const balances = await transaction.$queryRaw<StockRow[]>`
    SELECT id, variant_id AS "variantId", on_hand AS "onHand", reserved
    FROM stock WHERE id IN (${uuidList(stockIds)}) ORDER BY id FOR UPDATE
  `;
  if (balances.length !== stockIds.length) throw new ProcurementWriteError(404);
  return new Map(balances.map((row) => [row.id, row]));
}

export function listStockAlertRecords(
  prisma: PrismaClient,
  { q, page, limit, warehouseId, variantId }: { q: string; page: number; limit: number; warehouseId?: string; variantId?: string },
) {
  const warehouseMatch = warehouseId ? Prisma.sql`AND s.warehouse_id = ${warehouseId}::uuid` : Prisma.empty;
  const variantMatch = variantId ? Prisma.sql`AND s.variant_id = ${variantId}::uuid` : Prisma.empty;
  const skuMatch = q ? Prisma.sql`AND strpos(lower(v.sku), lower(${q})) > 0` : Prisma.empty;
  const belowThreshold = Prisma.sql`
      FROM stock AS s
      JOIN warehouses AS w ON w.id = s.warehouse_id AND w.active
      JOIN variants AS v ON v.id = s.variant_id AND v.active
      WHERE s.on_hand - s.reserved <= s.threshold ${warehouseMatch} ${variantMatch} ${skuMatch}
    `;
  return prisma.$transaction([
    prisma.$queryRaw<{ total: number }[]>`SELECT count(*)::int AS total ${belowThreshold}`,
    prisma.$queryRaw`
        SELECT s.id, s.warehouse_id AS "warehouseId", s.variant_id AS "variantId", w.code AS "warehouseCode",
               v.sku, s.on_hand AS "onHand", s.reserved, s.threshold, s.on_hand - s.reserved AS available,
               CASE WHEN s.on_hand = s.reserved THEN 'out_of_stock' ELSE 'low_stock' END AS severity
        ${belowThreshold}
        ORDER BY available ASC, v.sku ASC, s.id ASC OFFSET ${(page - 1) * limit} LIMIT ${limit}
      `,
  ], { isolationLevel: "RepeatableRead" });
}

export function updateStockThreshold(tx: Prisma.TransactionClient, id: string, threshold: number) {
  return tx.stock.update({ where: { id }, data: { threshold }, select: { id: true } });
}

export const stockSelection = {
  id: true, warehouseId: true, variantId: true, onHand: true, reserved: true, threshold: true,
} as const;

export async function listStockRecords(transaction: Prisma.TransactionClient, where: Prisma.StockWhereInput, page: number, limit: number) {
  return Promise.all([
    transaction.stock.aggregate({ where, _sum: { onHand: true, reserved: true }, _count: true }),
    transaction.stock.findMany({
      where, select: stockSelection, orderBy: [{ warehouseId: "asc" }, { variantId: "asc" }],
      skip: (page - 1) * limit, take: limit,
    }),
  ]);
}

export async function findStockRecord(transaction: Prisma.TransactionClient, id: string) {
  return transaction.stock.findUnique({ where: { id: id }, select: stockSelection });
}
