import { randomUUID } from "node:crypto";
import type { z } from "zod";
import { Prisma, type PrismaClient } from "../../../generated/prisma/client.ts";
import { ProcurementWriteError, writeProcurement } from "../../procurement/procurement-write.ts";
import { approvedReturnClaims } from "../repositories/stock-lot.repository.ts";
import type { adjustStockInput } from "../schemas/adjust-stock.schema.ts";
import type { transferStockInput } from "../schemas/transfer-stock.schema.ts";

const MAX_QUANTITY = 2_147_483_647;

type StockRow = { id: string; variantId: string; onHand: number; reserved: number };
type Actor = { userId: string; sessionId: string };

async function lockActiveStock(transaction: Prisma.TransactionClient, stockIds: string[]) {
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

export async function transferStock(
  prisma: PrismaClient, actor: Actor, key: string, data: z.infer<typeof transferStockInput>,
) {
  return writeProcurement(prisma, actor, key, {
    collection: "inventory", action: "stock.transfer", operation: "transfer", targetCollection: "movements", id: data.stockId, data,
  }, async (transaction) => {
    const { stockId, targetId, quantity, reason } = data;
    const balances = await lockActiveStock(transaction, [stockId, targetId]);
    const source = balances.get(stockId);
    const target = balances.get(targetId);
    if (!source || !target) throw new ProcurementWriteError(404);
    if (source.variantId !== target.variantId) throw new ProcurementWriteError(400);
    if (quantity > source.onHand - source.reserved || target.onHand + quantity > MAX_QUANTITY) {
      throw new ProcurementWriteError(409);
    }

    const lots = await transaction.stockLot.findMany({
      where: { stockId, sellableQty: { gt: 0 } },
      orderBy: [{ receivedAt: "asc" }, { id: "asc" }],
    });
    const claims = await approvedReturnClaims(transaction, lots.map(({ id }) => id));
    const reference = randomUUID();
    const movements: Prisma.MovementCreateManyInput[] = [];
    let remaining = quantity;
    for (const lot of lots) {
      if (remaining === 0) break;
      const units = Math.min(remaining, lot.sellableQty - (claims.get(lot.id)?.sellable ?? 0));
      if (units <= 0) continue;
      await transaction.stockLot.update({ where: { id: lot.id }, data: { sellableQty: { decrement: units } } });
      const destination = { receiptLineId: lot.receiptLineId, stockId: targetId };
      const targetLot = await transaction.stockLot.upsert({
        where: { receiptLineId_stockId: destination },
        create: { ...destination, unitCost: lot.unitCost, receivedAt: lot.receivedAt, sellableQty: units },
        update: { sellableQty: { increment: units } },
        select: { id: true },
      });
      const shared = { reference, reason, staffId: actor.userId, receiptLineId: lot.receiptLineId };
      movements.push(
        { ...shared, stockId, lotId: lot.id, kind: "transfer_out", delta: -units, operationKey: `${reference}:${lot.id}:out` },
        { ...shared, stockId: targetId, lotId: targetLot.id, kind: "transfer_in", delta: units, operationKey: `${reference}:${lot.id}:in` },
      );
      remaining -= units;
    }
    if (remaining > 0) throw new ProcurementWriteError(409);

    await transaction.stock.update({ where: { id: stockId }, data: { onHand: { decrement: quantity } } });
    await transaction.stock.update({ where: { id: targetId }, data: { onHand: { increment: quantity } } });
    await transaction.movement.createMany({ data: movements });
    return { id: reference };
  });
}

export async function adjustStock(
  prisma: PrismaClient, actor: Actor, key: string, data: z.infer<typeof adjustStockInput>,
) {
  return writeProcurement(prisma, actor, key, {
    collection: "inventory", action: "stock.adjust", operation: "adjust", targetCollection: "movements", id: data.stockId, data,
  }, async (transaction) => {
    const { stockId, lotId, delta, reason, verifiedCount } = data;
    const stock = (await lockActiveStock(transaction, [stockId])).get(stockId);
    if (!stock) throw new ProcurementWriteError(404);
    const lot = await transaction.stockLot.findFirst({ where: { id: lotId, stockId } });
    if (!lot) throw new ProcurementWriteError(404);

    const onHand = stock.onHand + delta;
    const sellableQty = lot.sellableQty + delta;
    const claims = await approvedReturnClaims(transaction, [lotId]);
    if (onHand < stock.reserved || onHand > MAX_QUANTITY
      || sellableQty < (claims.get(lotId)?.sellable ?? 0) || sellableQty > MAX_QUANTITY) {
      throw new ProcurementWriteError(409);
    }
    if (verifiedCount && (verifiedCount.quantity !== sellableQty
      || (lot.sellableQty === 0 && (lot.quarantineQty > 0 || lot.damagedQty > 0)))) {
      throw new ProcurementWriteError(409);
    }

    const reference = randomUUID();
    await transaction.stockLot.update({ where: { id: lot.id }, data: { sellableQty } });
    await transaction.stock.update({ where: { id: stockId }, data: { onHand } });
    const movement = await transaction.movement.create({
      data: {
        stockId, lotId, reference, operationKey: reference, receiptLineId: lot.receiptLineId,
        staffId: actor.userId, kind: "adjustment", delta, reason,
        verifiedCountRef: verifiedCount?.reference, verifiedCount: verifiedCount?.quantity,
      },
      select: { id: true },
    });
    return { id: movement.id, available: onHand - stock.reserved };
  });
}
