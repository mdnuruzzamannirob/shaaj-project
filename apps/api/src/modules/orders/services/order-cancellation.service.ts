import { queueOrderNotice } from "../../notifications/services/notifications.service.ts";
import { createHash } from "node:crypto";
import type { Prisma, PrismaClient } from "../../../generated/prisma/client.ts";
import { recordStaffMutation } from "../../audit/audit.service.ts";
import { releaseActiveStockHolds } from "../../inventory/repositories/stock-reservation.repository.ts";
import { voidPendingCodCollection } from "../../payments/repositories/payments.repository.ts";
import { canCancelCodOrder } from "../policies/order-cancellation.policy.ts";
import {
  findOrderOperationRetry, findOrderToCancel, lockCheckoutOrder, recordOrderOperationRetry, recordOrderCancellation,
} from "../repositories/orders.repository.ts";

export class OrderCancellationError extends Error {
  readonly status: 404 | 409;

  constructor(status: 404 | 409) {
    super("Order cancellation rejected");
    this.status = status;
  }
}

type CancellationActor = { ownership: Prisma.OrderWhereInput[] } | { staffId: string };

export function cancelOrder(prisma: PrismaClient, id: string, key: string, reason: string, actor: CancellationActor) {
  const scope = `order-cancel:${id}:${"staffId" in actor ? actor.staffId : "shopper"}`;
  const requestHash = createHash("sha256").update(reason).digest("hex");
  return prisma.$transaction(async (transaction) => {
    if (!await lockCheckoutOrder(transaction, id)) throw new OrderCancellationError(404);
    const order = await findOrderToCancel(transaction, id, "ownership" in actor ? { OR: actor.ownership } : {});
    if (!order) throw new OrderCancellationError(404);

    const now = new Date();
    const prior = await findOrderOperationRetry(transaction, scope, key);
    if (prior && prior.expiresAt > now) {
      if (prior.requestHash !== requestHash) throw new OrderCancellationError(409);
      return prior.result;
    }
    if (!canCancelCodOrder(order)) throw new OrderCancellationError(409);

    await releaseActiveStockHolds(transaction, id, "released");
    await voidPendingCodCollection(transaction, id);
    await recordOrderCancellation(transaction, id, reason);
    await queueOrderNotice(transaction, "order.cancelled", id);
    if ("staffId" in actor) await recordStaffMutation(transaction, actor.staffId, "order.cancel", `orders/${id}`);
    const result = { id, status: "cancelled" };
    await recordOrderOperationRetry(transaction, {
      scope, key, requestHash, result, expiresAt: new Date(now.getTime() + 86_400_000),
    });
    return result;
  });
}
