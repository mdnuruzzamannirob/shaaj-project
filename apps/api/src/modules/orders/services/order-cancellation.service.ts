import { queueOrderNotice } from "../../notifications/services/notifications.service.ts";
import { createHash } from "node:crypto";
import type { Prisma, PrismaClient } from "../../../generated/prisma/client.ts";
import { recordStaffMutation } from "../../audit/audit.service.ts";
import { releaseActiveStockHolds } from "../../inventory/repositories/stock-reservation.repository.ts";
import { voidPendingCodCollection, voidUnpaidOnlineAttempts } from "../../payments/repositories/payments.repository.ts";
import { canCancelCodOrder } from "../policies/order-cancellation.policy.ts";
import {
  findOrderOperationRetry, findOrderToCancel, findPackingActor, lockCheckoutOrder, recordOrderOperationRetry, recordOrderCancellation,
} from "../repositories/orders.repository.ts";

export class OrderCancellationError extends Error {
  readonly status: 403 | 404 | 409;

  constructor(status: 403 | 404 | 409) {
    super("Order cancellation rejected");
    this.status = status;
  }
}

type CancellationActor = { ownership: Prisma.OrderWhereInput[] } | { staffId: string; sessionId: string };

export function cancelOrder(prisma: PrismaClient, id: string, key: string, reason: string, actor: CancellationActor) {
  const scope = `order-cancel:${id}:${"staffId" in actor ? actor.staffId : "shopper"}`;
  const requestHash = createHash("sha256").update(reason).digest("hex");
  return prisma.$transaction(async (transaction) => {
    if (!await lockCheckoutOrder(transaction, id)) throw new OrderCancellationError(404);
    if ("staffId" in actor && !await findPackingActor(transaction, { userId: actor.staffId, sessionId: actor.sessionId })) throw new OrderCancellationError(403);
    const order = await findOrderToCancel(transaction, id, "ownership" in actor ? { OR: actor.ownership } : {});
    if (!order) throw new OrderCancellationError(404);

    const now = new Date();
    const prior = await findOrderOperationRetry(transaction, scope, key);
    if (prior && prior.expiresAt > now) {
      if (prior.requestHash !== requestHash) throw new OrderCancellationError(409);
      return prior.result;
    }
    const unpaidOnline = ["bkash", "sslcommerz"].includes(order.paymentMethod ?? "") && order.status === "awaiting_payment"
      && order.shipments.length === 0 && order.payments.every((payment) => payment.provider === order.paymentMethod && ["pending", "void"].includes(payment.status)
        && !payment.verifiedAt && !payment.reviewReason);
    const paid = order.payments.filter((payment) => payment.provider === order.paymentMethod && payment.status === "paid"
      && payment.currency === "BDT" && payment.amount === order.total && payment.verifiedAt && payment.transactionReference
      && !payment.reviewReason);
    if (["bkash", "sslcommerz"].includes(order.paymentMethod ?? "") && ["confirmed", "packed"].includes(order.status)
      && order.shipments.length === 0 && paid.length === 1
      && order.payments.every((payment) => payment.id === paid[0].id || payment.status === "void")) {
      await transaction.payment.update({ where: { id: paid[0].id }, data: { status: "review", reviewReason: "cancellation_refund_review", checkoutUrl: null } });
      await transaction.orderEvent.create({ data: { orderId: id, status: "refund_review_pending", reason } });
      if ("staffId" in actor) await recordStaffMutation(transaction, actor.staffId, "order.cancel", `orders/${id}`);
      const result = { id, status: "refund_review_pending" };
      await recordOrderOperationRetry(transaction, { scope, key, requestHash, result, expiresAt: new Date(now.getTime() + 86_400_000) });
      return result;
    }
    if (!unpaidOnline && !canCancelCodOrder(order)) throw new OrderCancellationError(409);

    await releaseActiveStockHolds(transaction, id, "released");
    await voidPendingCodCollection(transaction, id);
    if (unpaidOnline) await voidUnpaidOnlineAttempts(transaction, id);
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
