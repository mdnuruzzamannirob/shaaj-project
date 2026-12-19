import type { z } from "zod";
import type { Prisma, PrismaClient } from "../../../generated/prisma/client.ts";
import { ProcurementWriteError, writeProcurement } from "../../procurement/procurement-write.ts";
import type { createInspectionInput } from "../schemas/create-inspection.schema.ts";
import type { cancelInspectionInput, completeInspectionInput } from "../schemas/record-inspection-result.schema.ts";

type Actor = { userId: string; sessionId: string };
type InspectionResult =
  | { operation: "complete"; data: z.infer<typeof completeInspectionInput> }
  | { operation: "cancel"; data: z.infer<typeof cancelInspectionInput> };

async function lockInspectionLot(transaction: Prisma.TransactionClient, lotId: string) {
  const source = await transaction.stockLot.findUnique({
    where: { id: lotId }, select: { stockId: true, stock: { select: { warehouseId: true } } },
  });
  if (!source) throw new ProcurementWriteError(404);
  const [warehouse] = await transaction.$queryRaw<{ id: string }[]>`
    SELECT id FROM warehouses WHERE id = ${source.stock.warehouseId}::uuid AND active FOR SHARE
  `;
  if (!warehouse) throw new ProcurementWriteError(409);
  const [stock] = await transaction.$queryRaw<{ onHand: number }[]>`
    SELECT on_hand AS "onHand" FROM stock WHERE id = ${source.stockId}::uuid FOR UPDATE
  `;
  const [lot] = await transaction.$queryRaw<{ quarantine: number; damaged: number; receiptLineId: string }[]>`
    SELECT quarantine_qty AS quarantine, damaged_qty AS damaged, receipt_line_id AS "receiptLineId"
    FROM stock_lots WHERE id = ${lotId}::uuid FOR UPDATE
  `;
  if (!stock || !lot) throw new ProcurementWriteError(404);
  return { ...lot, ...stock, stockId: source.stockId };
}

export async function claimInspection(
  prisma: PrismaClient, actor: Actor, key: string, data: z.infer<typeof createInspectionInput>,
) {
  return writeProcurement(prisma, actor, key, {
    collection: "quality-control", operation: "inspect", targetCollection: "inspections",
    action: "inspection.claim", id: data.lotId, data,
  }, async (transaction) => {
    const lot = await lockInspectionLot(transaction, data.lotId);
    const pending = await transaction.inspection.aggregate({
      where: { lotId: data.lotId, status: "pending" }, _sum: { quantity: true },
    });
    if (data.quantity > lot.quarantine - (pending._sum.quantity ?? 0)) throw new ProcurementWriteError(409);
    return transaction.inspection.create({
      data: { ...data, inspectorId: actor.userId, status: "pending" },
      select: { id: true, status: true },
    });
  });
}

export async function recordInspectionResult(
  prisma: PrismaClient, actor: Actor, key: string, id: string, result: InspectionResult,
) {
  return writeProcurement(prisma, actor, key, {
    collection: "quality-control", operation: result.operation, targetCollection: "inspections",
    permission: result.operation === "cancel" ? "quality-control.inspect" : undefined,
    action: result.operation === "complete" ? "inspection.complete" : "inspection.cancel",
    id, data: result.data,
  }, async (transaction) => {
    const source = await transaction.inspection.findUnique({ where: { id }, select: { lotId: true } });
    if (!source) throw new ProcurementWriteError(404);
    const lot = await lockInspectionLot(transaction, source.lotId);
    const inspection = await transaction.inspection.findUniqueOrThrow({
      where: { id }, select: { status: true, quantity: true },
    });
    if (inspection.status !== "pending") throw new ProcurementWriteError(409);

    if (result.operation === "cancel") {
      return transaction.inspection.update({
        where: { id }, data: { status: "cancelled", reason: result.data.reason },
        select: { id: true, status: true },
      });
    }
    const { accepted, rejected, reason } = result.data;
    if (accepted + rejected !== inspection.quantity) throw new ProcurementWriteError(400);
    if (lot.quarantine < inspection.quantity || lot.onHand + accepted > 2_147_483_647
      || lot.damaged + rejected > 2_147_483_647) throw new ProcurementWriteError(409);
    const inspectedAt = new Date();
    await transaction.stockLot.update({
      where: { id: source.lotId }, data: {
        quarantineQty: { decrement: inspection.quantity },
        sellableQty: { increment: accepted },
        damagedQty: { increment: rejected },
      },
    });
    if (accepted > 0) {
      await transaction.stock.update({ where: { id: lot.stockId }, data: { onHand: { increment: accepted } } });
      await transaction.movement.create({
        data: {
          stockId: lot.stockId, lotId: source.lotId, receiptLineId: lot.receiptLineId, staffId: actor.userId,
          kind: "inspection_release", reference: id, operationKey: `inspection:${id}:sellable`, delta: accepted, reason,
        },
      });
    }
    if (rejected > 0) {
      await transaction.damageEvent.create({
        data: {
          lotId: source.lotId, actorId: actor.userId, kind: "inspection_reject", quantity: rejected,
          reason, occurredAt: inspectedAt, operationKey: `inspection:${id}:damaged`,
        },
      });
    }
    await transaction.inspection.update({
      where: { id }, data: { accepted, rejected, reason, inspectedAt, status: "completed" },
    });
    return { id, status: "completed", sellableAdded: accepted, damagedAdded: rejected };
  });
}
