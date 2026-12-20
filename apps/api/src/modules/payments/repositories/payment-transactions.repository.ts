import type { Prisma } from "../../../generated/prisma/client.ts";

export function findBkashAttempt(database: Prisma.TransactionClient, reference: string) {
  return database.payment.findUnique({
    where: { provider_reference: { provider: "bkash", reference } },
    select: { id: true, orderId: true, status: true, verifiedAt: true, callbackProof: true },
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

export function readBkashVerificationState(transaction: Prisma.TransactionClient, id: string, now: Date) {
  return transaction.payment.findUniqueOrThrow({
    where: { id },
    select: {
      status: true, verifiedAt: true, reference: true, amount: true, currency: true,
      order: { select: {
        id: true, number: true, total: true, status: true, expiresAt: true, paymentMethod: true,
        lines: { select: {
          quantity: true,
          reservations: { where: { status: "active", expiresAt: { gt: now } }, select: { quantity: true } },
        } },
      } },
    },
  });
}

export async function confirmVerifiedBkashOrder(
  transaction: Prisma.TransactionClient, paymentId: string, orderId: string, reference: string, verifiedAt: Date,
) {
  await transaction.payment.update({
    where: { id: paymentId }, data: { status: "paid", transactionReference: reference, verifiedAt, checkoutUrl: null },
  });
  await transaction.reservation.updateMany({
    where: { line: { orderId }, status: "active" }, data: { expiresAt: null },
  });
  await transaction.order.update({
    where: { id: orderId }, data: { status: "confirmed", expiresAt: null },
  });
  await transaction.orderEvent.create({
    data: { orderId, status: "confirmed", reason: "Verified bKash payment" },
  });
}

export function recordBkashReview(
  transaction: Prisma.TransactionClient, id: string, reviewReason: string,
  evidence?: { transactionReference: string; verifiedAt: Date },
) {
  return transaction.payment.updateMany({
    where: { id, status: { in: ["pending", "void", "review"] }, verifiedAt: null, reviewReason: null },
    data: { ...evidence, status: "review", reviewReason, checkoutUrl: null },
  });
}
