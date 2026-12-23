import { createHash } from "node:crypto";
import type { z } from "zod";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { postVerifiedRefundCredits } from "../finance/listeners/refund-completed.listener.ts";
import { releaseActiveStockHolds } from "../inventory/repositories/stock-reservation.repository.ts";
import { queueOrderNotice } from "../notifications/services/notifications.service.ts";
import { findOrderOperationRetry, lockOrderForTransition, recordOrderCancellation, recordOrderOperationRetry } from "../orders/repositories/orders.repository.ts";
import { ProcurementWriteError, writeProcurement } from "../procurement/procurement-write.ts";
import { refundComponents, refundTotal } from "./policies/refund-eligibility.policy.ts";
import {
  createRefund, findCustomerRefundClaim, findOriginalRefundPayment, findRefundForAction, findRefundForClaim,
  findPaidCancellationPayment, findRefundForPayment, listCommittedRefunds, lockRefundPayment, saveRefundPaymentStatus, saveRefundStatus,
} from "./refunds.repository.ts";
import type { refundActionInput } from "./schemas/approve-refund.schema.ts";
import type { createRefundInput } from "./schemas/create-refund.schema.ts";
import type { startPaidCancellationRefundInput } from "./schemas/start-paid-cancellation-refund.schema.ts";

export function requestPaidCancellationRefund(prisma: PrismaClient, actor: { userId: string; sessionId: string }, key: string,
  input: z.infer<typeof startPaidCancellationRefundInput>) {
  return writeProcurement(prisma, actor, key, {
    collection: "refunds", operation: "create", action: "refund.request", id: input.paymentId, data: input,
  }, async (tx) => {
    const initial = await findPaidCancellationPayment(tx, input.paymentId);
    if (!initial || !await lockOrderForTransition(tx, initial.orderId)) throw new ProcurementWriteError(404);
    if (!await lockRefundPayment(tx, input.paymentId)) throw new ProcurementWriteError(404);
    const payment = await findPaidCancellationPayment(tx, input.paymentId);
    if (!payment) throw new ProcurementWriteError(404);
    const { order } = payment;
    if (!["bkash", "sslcommerz"].includes(payment.provider) || payment.status !== "review"
      || !["risk_rejection_refund_review", "cancellation_refund_review"].includes(payment.reviewReason ?? "") || !payment.verifiedAt || !payment.transactionReference
      || payment.currency !== "BDT" || payment.provider !== order.paymentMethod || !["confirmed", "packed"].includes(order.status)
      || (payment.reviewReason === "risk_rejection_refund_review" && (order.riskStatus !== "rejected" || order.status !== "confirmed"))
      || order.shipments.length > 0 || await findRefundForPayment(tx, payment.id)
      || order.subtotal === null || order.discount === null || order.tax === null || order.shipping === null || order.total === null) {
      throw new ProcurementWriteError(409);
    }
    const merchandiseCredit = order.subtotal - order.discount;
    if (merchandiseCredit < 0n || order.tax < 0n || order.shipping < 0n
      || merchandiseCredit + order.tax + order.shipping !== order.total || payment.amount !== order.total) {
      throw new ProcurementWriteError(409);
    }
    const refund = await createRefund(tx, {
      paymentId: payment.id, provider: payment.provider, amount: payment.amount, status: "requested", reason: input.reason,
      merchandiseCredit, shippingCredit: order.shipping, taxCredit: order.tax, returnId: null,
    });
    await releaseActiveStockHolds(tx, payment.orderId, "released");
    await recordOrderCancellation(tx, payment.orderId, input.reason);
    await queueOrderNotice(tx, "order.cancelled", payment.orderId);
    return refund;
  });
}

export function requestRefund(prisma: PrismaClient, customerId: string, key: string, input: z.infer<typeof createRefundInput>) {
  return prisma.$transaction(async (tx) => {
    const reference = await findCustomerRefundClaim(tx, input.returnId, customerId);
    if (!reference || !await lockOrderForTransition(tx, reference.line.orderId)) throw new ProcurementWriteError(403);
    const claim = await findCustomerRefundClaim(tx, input.returnId, customerId);
    if (!claim) throw new ProcurementWriteError(403);
    const scope = `refund-request:${customerId}:${claim.line.orderId}`;
    const requestHash = createHash("sha256").update(JSON.stringify(input)).digest("hex");
    const now = new Date();
    const prior = await findOrderOperationRetry(tx, scope, key);
    if (prior && prior.expiresAt > now) {
      if (prior.requestHash !== requestHash) throw new ProcurementWriteError(409);
      return prior.result;
    }
    const order = claim.line.order;
    if (order.total === null || !order.paymentMethod || !["cod", "bkash", "sslcommerz"].includes(order.paymentMethod)
      || await findRefundForClaim(tx, claim.id)) throw new ProcurementWriteError(409);
    const payments = await findOriginalRefundPayment(tx, claim.line.orderId, order.paymentMethod, order.total);
    if (payments.length !== 1 || !await lockRefundPayment(tx, payments[0].id)) throw new ProcurementWriteError(409);
    const [payment] = payments;
    const committed = await listCommittedRefunds(tx, payment.id);
    const cap = refundComponents(claim, 0n, []);
    if (!cap) throw new ProcurementWriteError(409);
    const amount = refundTotal(cap);
    if (amount <= 0n || amount + committed.reduce((sum, refund) => sum + refund.amount, 0n) > payment.amount) {
      throw new ProcurementWriteError(409);
    }
    const result = await createRefund(tx, { ...cap, amount, paymentId: payment.id, provider: payment.provider,
      returnId: claim.id, status: "requested", reason: input.reason });
    await recordOrderOperationRetry(tx, { scope, key, requestHash, result, expiresAt: new Date(now.getTime() + 86_400_000) });
    return result;
  });
}

export function transitionRefund(prisma: PrismaClient, actor: { userId: string; sessionId: string }, key: string,
  id: string, input: z.infer<typeof refundActionInput>) {
  return writeProcurement(prisma, actor, key, {
    collection: "refunds", operation: "transition", action: `refund.${input.action}`, id, data: input,
  }, async (tx) => {
    const reference = await findRefundForAction(tx, id);
    if (!reference || !await lockOrderForTransition(tx, reference.payment.orderId)
      || !await lockRefundPayment(tx, reference.payment.id)) throw new ProcurementWriteError(404);
    const refund = await findRefundForAction(tx, id);
    if (!refund) throw new ProcurementWriteError(409);
    if (input.action === "reject") {
      if (!["requested", "approved"].includes(refund.status)) throw new ProcurementWriteError(409);
      return saveRefundStatus(tx, id, { status: "rejected", decisionReason: input.reason });
    }

    const { payment } = refund;
    const cancellationReview = payment.status === "review" && ["risk_rejection_refund_review", "cancellation_refund_review"].includes(payment.reviewReason ?? "");
    if ((!(["paid", "partially_refunded"].includes(payment.status)) && !cancellationReview)
      || payment.currency !== "BDT" || payment.provider !== refund.provider
      || payment.provider !== payment.order.paymentMethod || payment.amount !== payment.order.total
      || (payment.provider === "cod" ? !payment.collectedAt : !payment.verifiedAt || !payment.transactionReference)) {
      throw new ProcurementWriteError(409);
    }
    const committed = await listCommittedRefunds(tx, payment.id, id);
    const cap = refund.claim
      ? refundComponents(refund.claim, payment.order.shipping ?? 0n, committed)
      : { merchandiseCredit: refund.merchandiseCredit, shippingCredit: refund.shippingCredit, taxCredit: refund.taxCredit };
    const amounts = input.action === "process" ? refund : input;
    const credits = {
      merchandiseCredit: BigInt(amounts.merchandiseCredit),
      shippingCredit: BigInt(amounts.shippingCredit),
      taxCredit: BigInt(amounts.taxCredit),
    };
    const amount = refundTotal(credits);
    if (!cap || amount <= 0n || amount + committed.reduce((sum, record) => sum + record.amount, 0n) > payment.amount
      || credits.merchandiseCredit > cap.merchandiseCredit || credits.shippingCredit > cap.shippingCredit || credits.taxCredit > cap.taxCredit) {
      throw new ProcurementWriteError(409);
    }
    if (input.action === "approve") {
      if (refund.status !== "requested") throw new ProcurementWriteError(409);
      return saveRefundStatus(tx, id, { ...credits, amount, status: "approved", decisionReason: input.reason });
    }
    if (input.action === "process") {
      if (refund.status !== "approved") throw new ProcurementWriteError(409);
      return saveRefundStatus(tx, id, { status: "processing", decisionReason: input.reason });
    }
    if (refund.status !== "processing" || input.sourceReference !== (payment.transactionReference ?? payment.reference)
      || input.reference === input.sourceReference || credits.merchandiseCredit !== refund.merchandiseCredit
      || credits.shippingCredit !== refund.shippingCredit || credits.taxCredit !== refund.taxCredit) throw new ProcurementWriteError(409);

    const totalVerified = amount + committed.filter(({ status }) => status === "refunded")
      .reduce((sum, record) => sum + record.amount, 0n);
    await saveRefundPaymentStatus(tx, payment.id, totalVerified === payment.amount ? "refunded" : "partially_refunded");
    const completedAt = new Date();
    const result = await saveRefundStatus(tx, id, { status: "refunded", reference: input.reference, completedAt, decisionReason: input.reason });
    if (refund.claim) {
      await postVerifiedRefundCredits(tx, { refundId: id, orderId: payment.orderId, lineId: refund.claim.line.id, ...credits, completedAt });
    }
    await queueOrderNotice(tx, "refund.verified", payment.orderId, id);
    return result;
  });
}
