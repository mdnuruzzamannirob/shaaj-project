import { Prisma } from "../../../generated/prisma/client.ts";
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
