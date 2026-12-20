import { randomUUID } from "node:crypto";
import type { z } from "zod";
import type { PrismaClient } from "../../../generated/prisma/client.ts";
import { appendFinancialEvent } from "../../finance/repositories/financial-event.repository.ts";
import { ProcurementWriteError, writeProcurement } from "../../procurement/procurement-write.ts";
import { approvedReturnClaims, lockActiveLot } from "../repositories/stock-lot.repository.ts";
import type { damagedStockActionInput } from "../schemas/dispose-damaged-stock.schema.ts";

export async function recordDamagedStockAction(
  prisma: PrismaClient, actor: { userId: string; sessionId: string }, key: string,
  data: z.infer<typeof damagedStockActionInput>,
) {
  const { lotId, action, quantity, reason } = data;
  return writeProcurement(prisma, actor, key, {
    collection: "inventory", operation: "damage", targetCollection: "damage-events",
    action: action === "damage" ? "inventory.damage" : "inventory.dispose", id: lotId, data,
  }, async (transaction) => {
    const lot = await lockActiveLot(transaction, lotId);
    const remainingDamaged = lot.damaged + (action === "damage" ? quantity : -quantity);
    const claims = action === "dispose" ? await approvedReturnClaims(transaction, [lotId]) : undefined;
    if (remainingDamaged < (claims?.get(lotId)?.damaged ?? 0) || remainingDamaged > 2_147_483_647
      || (action === "damage" && (quantity > lot.sellable || quantity > lot.onHand - lot.reserved))) {
      throw new ProcurementWriteError(409);
    }
    const loss = action === "dispose" ? BigInt(quantity) * lot.unitCost : 0n;
    if (loss > 9_223_372_036_854_775_807n) throw new ProcurementWriteError(400);
    const now = new Date();
    const event = await transaction.damageEvent.create({
      data: { lotId, actorId: actor.userId, kind: action, quantity, reason, occurredAt: now, operationKey: `damage:${randomUUID()}` },
      select: { id: true },
    });
    await transaction.stockLot.update({
      where: { id: lotId },
      data: { damagedQty: remainingDamaged, ...(action === "damage" ? { sellableQty: { decrement: quantity } } : {}) },
    });
    if (action === "damage") {
      await transaction.stock.update({ where: { id: lot.stockId }, data: { onHand: { decrement: quantity } } });
      await transaction.movement.create({
        data: {
          stockId: lot.stockId, lotId, receiptLineId: lot.receiptLineId, staffId: actor.userId,
          kind: "damage", reference: event.id, operationKey: `damage:${event.id}:sellable`, delta: -quantity, reason,
        },
      });
    } else {
      await appendFinancialEvent(transaction, {
        data: {
          damageId: event.id, kind: "stock_loss", amount: loss,
          direction: "debit", recognizedAt: now, eventKey: `damage:${event.id}:loss`,
        },
      });
    }
    return { id: event.id, remainingDamaged, loss: loss <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(loss) : loss.toString() };
  });
}
