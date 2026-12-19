import type { z } from "zod";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { ProcurementWriteError, writeProcurement } from "../procurement/procurement-write.ts";
import type { receivePurchaseInput } from "./schemas/receive-purchase.schema.ts";

const MAX_LEDGER_AMOUNT = 9_223_372_036_854_775_807n;

export async function receivePurchase(
  prisma: PrismaClient,
  actor: { userId: string; sessionId: string },
  key: string,
  purchaseId: string,
  data: z.infer<typeof receivePurchaseInput>,
) {
  return writeProcurement(prisma, actor, key, {
    collection: "purchases", action: "receipt.create", operation: "receive", targetCollection: "receipts", id: purchaseId, data,
  }, async (transaction) => {
    const { warehouseId, lineId, quantity, reference } = data;
    const [purchase] = await transaction.$queryRaw<{ supplierId: string; status: string }[]>`
      SELECT supplier_id AS "supplierId", status FROM purchases WHERE id = ${purchaseId}::uuid FOR UPDATE
    `;
    if (!purchase) throw new ProcurementWriteError(404);
    if (purchase.status !== "confirmed") throw new ProcurementWriteError(409);

    const line = await transaction.purchaseLine.findFirst({
      where: { id: lineId, purchaseId }, select: { quantity: true, cost: true, variantId: true },
    });
    if (!line) throw new ProcurementWriteError(404);

    const received = await transaction.receiptLine.aggregate({ where: { lineId }, _sum: { quantity: true } });
    if (quantity > line.quantity - (received._sum.quantity ?? 0)) throw new ProcurementWriteError(409);
    const amount = BigInt(quantity) * line.cost;
    if (amount > MAX_LEDGER_AMOUNT) throw new ProcurementWriteError(400);

    const [warehouse] = await transaction.$queryRaw<{ id: string }[]>`
      SELECT id FROM warehouses WHERE id = ${warehouseId}::uuid AND active FOR SHARE
    `;
    if (!warehouse) throw new ProcurementWriteError(400);

    const receivedAt = new Date();
    const receipt = await transaction.receipt.create({
      data: { purchaseId, warehouseId, staffId: actor.userId, reference, receivedAt },
      select: { id: true },
    });
    const receiptLine = await transaction.receiptLine.create({
      data: { receiptId: receipt.id, lineId, quantity, unitCost: line.cost },
      select: { id: true },
    });
    const balanceKey = { warehouseId, variantId: line.variantId };
    await transaction.stock.createMany({ data: [balanceKey], skipDuplicates: true });
    const stock = await transaction.stock.findUniqueOrThrow({
      where: { warehouseId_variantId: balanceKey }, select: { id: true },
    });
    await transaction.stockLot.create({
      data: {
        receiptLineId: receiptLine.id, stockId: stock.id, unitCost: line.cost, quarantineQty: quantity, receivedAt,
      },
    });
    await transaction.supplierEntry.create({
      data: {
        supplierId: purchase.supplierId, receiptId: receipt.id, actorId: actor.userId,
        kind: "receipt", amount, reference, eventKey: `receipt:${receipt.id}`, occurredAt: receivedAt,
      },
    });

    const [outstanding] = await transaction.$queryRaw<{ exists: boolean }[]>`
      SELECT EXISTS (
        SELECT 1 FROM purchase_lines AS l
        LEFT JOIN receipt_lines AS r ON r.line_id = l.id
        WHERE l.purchase_id = ${purchaseId}::uuid
        GROUP BY l.id
        HAVING l.quantity > COALESCE(SUM(r.quantity), 0)
      ) AS exists
    `;
    const status = outstanding.exists ? "confirmed" : "received";
    if (status === "received") await transaction.purchase.update({ where: { id: purchaseId }, data: { status } });

    return { id: receipt.id, quantity, status, quarantineAdded: quantity };
  });
}
