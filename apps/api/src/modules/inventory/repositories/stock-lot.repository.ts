import type { Prisma } from "../../../generated/prisma/client.ts";
import { ProcurementWriteError } from "../../procurement/procurement-write.ts";

export async function lockActiveLot(transaction: Prisma.TransactionClient, lotId: string) {
  const source = await transaction.stockLot.findUnique({
    where: { id: lotId }, select: { stockId: true, stock: { select: { warehouseId: true } } },
  });
  if (!source) throw new ProcurementWriteError(404);
  const [warehouse] = await transaction.$queryRaw<{ id: string }[]>`
    SELECT id FROM warehouses WHERE id = ${source.stock.warehouseId}::uuid AND active FOR SHARE
  `;
  if (!warehouse) throw new ProcurementWriteError(409);
  const [stock] = await transaction.$queryRaw<{ onHand: number; reserved: number }[]>`
    SELECT on_hand AS "onHand", reserved FROM stock WHERE id = ${source.stockId}::uuid FOR UPDATE
  `;
  const [lot] = await transaction.$queryRaw<{ quarantine: number; damaged: number; sellable: number; unitCost: bigint; receiptLineId: string }[]>`
    SELECT quarantine_qty AS quarantine, damaged_qty AS damaged, sellable_qty AS sellable,
           unit_cost AS "unitCost", receipt_line_id AS "receiptLineId"
    FROM stock_lots WHERE id = ${lotId}::uuid FOR UPDATE
  `;
  if (!stock || !lot) throw new ProcurementWriteError(404);
  return { ...lot, ...stock, stockId: source.stockId };
}
