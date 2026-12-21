import type { Prisma } from "../../../generated/prisma/client.ts";

// Payment callbacks must serialize legacy orders too, including those without a quote.
export function lockPaymentOrder(transaction: Prisma.TransactionClient, id: string) {
  return transaction.$queryRaw`SELECT id FROM orders WHERE id = ${id}::uuid FOR UPDATE`;
}

export function findGatewayAttempt(database: Prisma.TransactionClient, provider: "bkash" | "sslcommerz", reference: string) {
  return database.payment.findUnique({
    where: { provider_reference: { provider, reference } },
    select: { id: true, orderId: true, status: true, verifiedAt: true, callbackProof: true,
      reviewReason: true, gatewayValidationId: true },
  });
}

export function claimBkashExecution(transaction: Prisma.TransactionClient, id: string, now: Date) {
  return transaction.payment.updateMany({
    where: {
      id, status: "pending", executionStartedAt: null,
      order: { status: "awaiting_payment", expiresAt: { gt: now } },
    },
    data: { executionStartedAt: now },
  });
}

export function readPaymentVerificationState(transaction: Prisma.TransactionClient, id: string, now: Date) {
  return transaction.payment.findUniqueOrThrow({
    where: { id },
    select: {
      status: true, verifiedAt: true, reference: true, amount: true, currency: true, reviewReason: true,
      order: { select: {
        id: true, number: true, total: true, status: true, expiresAt: true, paymentMethod: true,
        lines: { select: {
          quantity: true,
          reservations: { where: { status: "active", exchangeId: null, expiresAt: { gt: now } }, select: { quantity: true } },
        } },
      } },
    },
  });
}

export async function confirmVerifiedOrder(
  transaction: Prisma.TransactionClient, paymentId: string, orderId: string, reason: string, flagged: boolean,
  evidence: { transactionReference: string; verifiedAt: Date; gatewayValidationId?: string },
) {
  await transaction.payment.update({
    where: { id: paymentId }, data: { ...evidence, status: "paid", checkoutUrl: null },
  });
  await transaction.reservation.updateMany({
    where: { line: { orderId }, status: "active", exchangeId: null }, data: { expiresAt: null },
  });
  await transaction.order.update({
    where: { id: orderId }, data: { status: "confirmed", expiresAt: null, ...(flagged ? { riskStatus: "flagged" } : {}) },
  });
  await transaction.orderEvent.create({
    data: { orderId, status: "confirmed", reason },
  });
}

export function recordPaymentReview(
  transaction: Prisma.TransactionClient, id: string, reviewReason: string,
  evidence?: { transactionReference: string; verifiedAt: Date; gatewayValidationId?: string },
) {
  return transaction.payment.updateMany({
    where: { id, status: { in: ["pending", "void", "review"] }, verifiedAt: null, reviewReason: null },
    data: { ...evidence, status: "review", reviewReason, checkoutUrl: null },
  });
}
