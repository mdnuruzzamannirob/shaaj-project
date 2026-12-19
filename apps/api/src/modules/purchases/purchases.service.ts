import type { z } from "zod";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { ProcurementWriteError, writeProcurement } from "../procurement/procurement-write.ts";
import type { draftPurchaseInput } from "./schemas/create-purchase.schema.ts";

export async function saveDraftPurchase(
  prisma: PrismaClient,
  actor: { userId: string; sessionId: string },
  key: string,
  data: z.infer<typeof draftPurchaseInput>,
  id?: string,
) {
  const operation = id ? "update" : "create";
  return writeProcurement(prisma, actor, key, {
    collection: "purchases", action: `purchase.${operation}`, operation, id, data,
  }, async (transaction) => {
    const { supplierId, lineItems, reference, status } = data;
    const supplier = await transaction.$queryRaw<{ id: string }[]>`
      SELECT id FROM suppliers WHERE id = ${supplierId}::uuid AND active FOR SHARE
    `;
    const variantIds = lineItems.map(({ variantId }) => variantId);
    if (!supplier.length || await transaction.variant.count({ where: { id: { in: variantIds } } }) !== variantIds.length) {
      throw new ProcurementWriteError(400);
    }

    let purchaseId = id;
    if (purchaseId) {
      const updated = await transaction.purchase.updateMany({
        where: { id: purchaseId, status: "draft" },
        data: { supplierId, reference },
      });
      if (!updated.count) {
        const exists = await transaction.purchase.findUnique({ where: { id: purchaseId }, select: { id: true } });
        throw new ProcurementWriteError(exists ? 409 : 404);
      }
      await transaction.purchaseLine.deleteMany({ where: { purchaseId } });
    } else {
      const purchase = await transaction.purchase.create({
        data: { supplierId, reference, status }, select: { id: true },
      });
      purchaseId = purchase.id;
    }

    await transaction.purchaseLine.createMany({
      data: lineItems.map(({ variantId, quantity, cost }) => ({ purchaseId, variantId, quantity, cost: BigInt(cost) })),
    });
    return { id: purchaseId };
  });
}

export async function confirmPurchase(
  prisma: PrismaClient,
  actor: { userId: string; sessionId: string },
  key: string,
  id: string,
) {
  return writeProcurement(prisma, actor, key, {
    collection: "purchases", action: "purchase.confirm", operation: "confirm", id, data: {},
  }, async (transaction) => {
    const [purchase] = await transaction.purchase.updateManyAndReturn({
      where: { id, status: "draft", lineItems: { some: {} } },
      data: { status: "confirmed" },
      select: { id: true, status: true },
    });
    if (!purchase) {
      const exists = await transaction.purchase.findUnique({ where: { id }, select: { id: true } });
      throw new ProcurementWriteError(exists ? 409 : 404);
    }
    return purchase;
  });
}
