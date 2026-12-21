import type { Prisma } from "../../../generated/prisma/client.ts";
import type { CartOwner } from "../../cart/cart-owner.ts";

export function createCodCollection(transaction: Prisma.TransactionClient, orderId: string, total: bigint) {
  return transaction.payment.create({
    data: { orderId, provider: "cod", reference: orderId, amount: total, currency: "BDT", status: "pending" },
    select: { id: true },
  });
}

export function voidPendingCodCollection(transaction: Prisma.TransactionClient, orderId: string) {
  return transaction.payment.updateMany({
    where: { orderId, provider: "cod", status: "pending" },
    data: { status: "void" },
  });
}

export const orderPaymentSummary = {
  orderBy: [{ createdAt: "desc" }, { id: "asc" }],
  select: { id: true, provider: true, status: true, amount: true, currency: true },
  take: 1,
} satisfies Prisma.Order$paymentsArgs;

export function findCheckoutForPayment(
  transaction: Prisma.TransactionClient, id: string, provider: string, owner: CartOwner, now: Date,
) {
  return transaction.order.findFirst({
    where: {
      id, quoteId: { not: null }, ...owner, paymentMethod: provider, status: "awaiting_payment", expiresAt: { gt: now },
      ...(owner.guestHash ? { quote: { cart: { guestExpiresAt: { gt: now } } } } : {}),
      lines: { some: { reservations: { some: { status: "active", exchangeId: null } } } },
    },
    select: {
      id: true, number: true, total: true, expiresAt: true,
      lines: { select: { quantity: true } },
      payments: {
        where: { provider }, take: 1, orderBy: [{ createdAt: "desc" }, { id: "asc" }],
        select: { id: true, initKey: true, checkoutUrl: true, status: true },
      },
    },
  });
}

export function beginHostedCheckout(
  transaction: Prisma.TransactionClient, data: Omit<Prisma.PaymentUncheckedCreateInput, "currency" | "status">,
) {
  return transaction.payment.create({
    data: { ...data, currency: "BDT", status: "initializing" },
    select: { id: true },
  });
}

export function removeUnsentCheckout(transaction: Prisma.TransactionClient, id: string) {
  return transaction.payment.deleteMany({ where: { id, status: "initializing" } });
}

export function saveHostedCheckout(
  transaction: Prisma.TransactionClient, id: string, status: "pending" | "review",
  session?: { reference: string; url: string; callbackProof?: string; gatewaySessionKey?: string },
) {
  return transaction.payment.update({
    where: { id, status: "initializing" },
    data: { status, reference: session?.reference, callbackProof: session?.callbackProof, gatewaySessionKey: session?.gatewaySessionKey,
      checkoutUrl: status === "pending" ? session?.url : null },
    select: { id: true },
  });
}

export const staffPaymentFields = {
  id: true, orderId: true, amount: true, currency: true, provider: true, status: true, reference: true,
  transactionReference: true, reviewReason: true, verifiedAt: true, collectedAt: true,
  settlement: { select: { id: true, reference: true, gross: true, fee: true, net: true, settledAt: true } },
} satisfies Prisma.PaymentSelect;

export async function listStaffPayments(database: Prisma.TransactionClient,
  query: { q: string; status?: string; page: number; limit: number }) {
  const where: Prisma.PaymentWhereInput = {
    status: query.status,
    ...(query.q ? { OR: [
      { reference: { contains: query.q, mode: "insensitive" } },
      { transactionReference: { contains: query.q, mode: "insensitive" } },
      { order: { number: { contains: query.q, mode: "insensitive" } } },
    ] } : {}),
  };
  const [items, total] = await Promise.all([
    database.payment.findMany({ where, select: staffPaymentFields, orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      skip: (query.page - 1) * query.limit, take: query.limit }),
    database.payment.count({ where }),
  ]);
  return { items, total, page: query.page, limit: query.limit };
}

export function findStaffPayment(database: Prisma.TransactionClient, id: string) {
  return database.payment.findUnique({ where: { id }, select: staffPaymentFields });
}

export function flagPaidCancellationReview(transaction: Prisma.TransactionClient, orderId: string) {
  return transaction.payment.updateMany({
    where: { orderId, provider: { in: ["bkash", "sslcommerz"] }, verifiedAt: { not: null }, reviewReason: null, status: { in: ["paid", "review"] } },
    data: { status: "review", reviewReason: "risk_rejection_refund_review", checkoutUrl: null },
  });
}
export function voidUnpaidOnlineAttempts(transaction: Prisma.TransactionClient, orderId: string) {
  return transaction.payment.updateMany({
    where: { orderId, provider: { in: ["bkash", "sslcommerz"] }, verifiedAt: null, status: { in: ["pending", "initializing"] } },
    data: { status: "void", checkoutUrl: null },
  });
}
