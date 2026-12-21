import { createHash } from "node:crypto";
import type { PrismaClient, Prisma } from "../../../generated/prisma/client.ts";
import { recordStaffMutation } from "../../audit/audit.service.ts";
import { releaseActiveStockHolds } from "../../inventory/repositories/stock-reservation.repository.ts";
import { hasPackingPrerequisites } from "../../orders/policies/order-status-transition.policy.ts";
import {
  findOrderOperationRetry, findOrderToPack, lockOrderForTransition, recordOrderCancellation, recordOrderOperationRetry,
} from "../../orders/repositories/orders.repository.ts";
import { flagPaidCancellationReview, voidPendingCodCollection, voidUnpaidOnlineAttempts } from "../../payments/repositories/payments.repository.ts";
import { appendRiskDecision, findRiskAssessment, findRiskDecisionActor } from "../repositories/risk-reviews.repository.ts";

export class RiskReviewError extends Error {
  readonly status: 403 | 404 | 409;
  constructor(status: 403 | 404 | 409) { super("Risk review rejected"); this.status = status; }
}
export function decideOrderRisk(prisma: PrismaClient, actor: { userId: string; sessionId: string },
  id: string, key: string, input: { action: "approve" | "reject"; reason: string }) {
  const scope = `risk-decision:${actor.userId}:${id}`;
  const requestHash = createHash("sha256").update(JSON.stringify(input)).digest("hex");
  return prisma.$transaction(async (tx) => {
    const initial = await findRiskAssessment(tx, id);
    if (!initial) throw new RiskReviewError(404);
    await lockOrderForTransition(tx, initial.orderId);
    if (!await findRiskDecisionActor(tx, actor)) throw new RiskReviewError(403);
    const prior = await findOrderOperationRetry(tx, scope, key);
    if (prior && prior.expiresAt > new Date()) {
      if (prior.requestHash !== requestHash) throw new RiskReviewError(409);
      return prior.result;
    }
    const order = (await findOrderToPack(tx, initial.orderId))!;
    if (!["pending", "flagged"].includes(order.riskStatus ?? "pending") ||
        !["awaiting_payment", "confirmed", "packed"].includes(order.status) || order.shipments.length > 0) throw new RiskReviewError(409);
    const status = input.action === "approve" ? "approved" : "rejected";
    await appendRiskDecision(tx, { orderId: order.id, status, reason: input.reason,
      hits: initial.hits as Prisma.InputJsonValue, reviewerId: actor.userId, reviewedAt: new Date() });
    let cancellationStatus: string | undefined;
    if (input.action === "reject") {
      const paid = order.payments.some((payment) => payment.verifiedAt !== null && ["paid", "review"].includes(payment.status));
      if (paid) {
        await flagPaidCancellationReview(tx, order.id);
        cancellationStatus = "refund_review_pending";
      } else {
        await releaseActiveStockHolds(tx, order.id, "released");
        await voidPendingCodCollection(tx, order.id);
        await voidUnpaidOnlineAttempts(tx, order.id);
        await recordOrderCancellation(tx, order.id, input.reason);
        cancellationStatus = "cancelled";
      }
    }
    await recordStaffMutation(tx, actor.userId, input.action === "approve" ? "risk-review.approve" : "risk-review.reject", `orders/${order.id}`);
    const current = (await findOrderToPack(tx, order.id))!;
    const result = { id, status, dispatchAllowed: hasPackingPrerequisites(current), ...(cancellationStatus ? { cancellationStatus } : {}) };
    await recordOrderOperationRetry(tx, { scope, key, requestHash, result, expiresAt: new Date(Date.now() + 86_400_000) });
    return result;
  });
}
