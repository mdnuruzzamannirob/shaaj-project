import { randomUUID } from "node:crypto";
import type { z } from "zod";
import type { Prisma, PrismaClient } from "../../../generated/prisma/client.ts";
import { approvedReturnClaims, lockActiveLots } from "../../inventory/repositories/stock-lot.repository.ts";
import { ProcurementWriteError, writeProcurement } from "../../procurement/procurement-write.ts";
import { returnCondition, type createPurchaseReturnInput } from "../schemas/create-purchase-return.schema.ts";
import { completeSupplierHandover } from "./purchase-return-status.service.ts";
import type { transitionPurchaseReturnInput } from "../schemas/approve-purchase-return.schema.ts";

type Actor = { userId: string; sessionId: string };
type Lines = z.infer<typeof createPurchaseReturnInput>["lines"];
const MAX_LEDGER_AMOUNT = 9_223_372_036_854_775_807n;

async function validateReturnClaims(transaction: Prisma.TransactionClient, supplierId: string, lines: Lines) {
  const lotIds = lines.map((line) => line.lotId);
  const { lots, stocks } = await lockActiveLots(transaction, lotIds);
  const [claims, pendingInspections] = await Promise.all([
    approvedReturnClaims(transaction, lotIds),
    transaction.inspection.groupBy({
      by: ["lotId"], where: { lotId: { in: lotIds }, status: "pending" }, _sum: { quantity: true },
    }),
  ]);
  const pending = new Map(pendingInspections.map(({ lotId, _sum }) => [lotId, _sum.quantity ?? 0]));
  const sellable = new Map<string, number>();
  const values = lines.map((line) => {
    const { lotId, condition, quantity } = line;
    const lot = lots.get(lotId);
    if (!lot || lot.supplierId !== supplierId) throw new ProcurementWriteError(409);
    const inspection = condition === "quarantine" ? pending.get(lotId) ?? 0 : 0;
    if (quantity > lot[condition] - (claims.get(lotId)?.[condition] ?? 0) - inspection) throw new ProcurementWriteError(409);
    if (condition === "sellable") sellable.set(lot.stockId, (sellable.get(lot.stockId) ?? 0) + quantity);
    return { ...line, credit: BigInt(quantity) * lot.unitCost };
  });
  for (const [id, quantity] of sellable) {
    const stock = stocks.get(id);
    if (!stock || quantity > stock.onHand - stock.reserved) throw new ProcurementWriteError(409);
  }
  if (values.reduce((sum, line) => sum + line.credit, 0n) > MAX_LEDGER_AMOUNT) throw new ProcurementWriteError(400);
  return { values, sellable };
}

export async function requestPurchaseReturn(
  prisma: PrismaClient, actor: Actor, key: string, data: z.infer<typeof createPurchaseReturnInput>,
) {
  return writeProcurement(prisma, actor, key, {
    collection: "purchase-returns", operation: "create", action: "purchase-return.request", data,
  }, async (transaction) => {
    const { values } = await validateReturnClaims(transaction, data.supplierId, data.lines);
    return transaction.purchaseReturn.create({
      data: {
        supplierId: data.supplierId, reason: data.reason, status: "requested",
        reference: `PR-${randomUUID()}`, lines: { create: values },
      },
      select: { id: true, status: true },
    });
  });
}

export async function transitionPurchaseReturn(
  prisma: PrismaClient, actor: Actor, key: string, id: string, data: z.infer<typeof transitionPurchaseReturnInput>,
) {
  return writeProcurement(prisma, actor, key, {
    collection: "purchase-returns", operation: "transition", action: `purchase-return.${data.action}`, id, data,
  }, async (transaction) => {
    const [current] = await transaction.$queryRaw<{ supplierId: string; status: string; reference: string }[]>`
      SELECT supplier_id AS "supplierId", status, reference FROM purchase_returns WHERE id = ${id}::uuid FOR UPDATE
    `;
    if (!current) throw new ProcurementWriteError(404);
    if (data.action === "complete") return completeSupplierHandover(transaction, actor.userId, { ...current, id }, data);
    if (current.status !== "requested" && !(current.status === "approved" && data.action === "cancel")) {
      throw new ProcurementWriteError(409);
    }

    if (data.action === "approve" || current.status === "approved") {
      const stored = await transaction.purchaseReturnLine.findMany({
        where: { purchaseReturnId: id }, select: { lotId: true, condition: true, quantity: true },
      });
      const lines = stored.map((line) => ({ ...line, condition: returnCondition.parse(line.condition) }));
      if (data.action === "approve") {
        const { sellable } = await validateReturnClaims(transaction, current.supplierId, lines);
        for (const [stockId, increment] of sellable) {
          await transaction.stock.update({ where: { id: stockId }, data: { reserved: { increment } } });
        }
      } else {
        const { lots } = await lockActiveLots(transaction, lines.map(({ lotId }) => lotId));
        const sellable = new Map<string, number>();
        for (const line of lines) {
          if (line.condition !== "sellable") continue;
          const lot = lots.get(line.lotId);
          if (!lot) throw new ProcurementWriteError(409);
          sellable.set(lot.stockId, (sellable.get(lot.stockId) ?? 0) + line.quantity);
        }
        for (const [stockId, decrement] of sellable) {
          await transaction.stock.update({ where: { id: stockId }, data: { reserved: { decrement } } });
        }
      }
    }
    const status = { approve: "approved", reject: "rejected", cancel: "cancelled" }[data.action];
    return transaction.purchaseReturn.update({
      where: { id },
      data: { status, decisionReason: data.reason, ...(data.action === "approve" ? { approvedBy: actor.userId } : {}) },
      select: { id: true, status: true },
    });
  });
}
