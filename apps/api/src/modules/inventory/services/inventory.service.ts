import type { Prisma, PrismaClient } from "../../../generated/prisma/client.ts";
import { findStockRecord, listStockRecords, lotBalances, stockSelection } from "../repositories/inventory.repository.ts";

function stockResponse(
  row: Prisma.StockGetPayload<{ select: typeof stockSelection }>,
  lots: ReadonlyMap<string, { quarantine: number; damaged: number }>,
) {
  return { ...row, ...(lots.get(row.id) ?? { quarantine: 0, damaged: 0 }), available: row.onHand - row.reserved };
}

export function readStockPage(prisma: PrismaClient, where: Prisma.StockWhereInput, page: number, limit: number) {
  return prisma.$transaction(async (transaction) => {
    const [aggregate, rows] = await listStockRecords(transaction, where, page, limit);
    const lots = await lotBalances(transaction, rows.map(({ id }) => id));
    return { aggregate, items: rows.map((row) => stockResponse(row, lots)) };
  }, { isolationLevel: "RepeatableRead" });
}

export function readStock(prisma: PrismaClient, id: string) {
  return prisma.$transaction(async (transaction) => {
    const row = await findStockRecord(transaction, id);
    return row ? stockResponse(row, await lotBalances(transaction, [row.id])) : null;
  }, { isolationLevel: "RepeatableRead" });
}
