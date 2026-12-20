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

export function findCheckoutForPayment(transaction: Prisma.TransactionClient, id: string, owner: CartOwner, now: Date) {
  return transaction.order.findFirst({
    where: {
      id, quoteId: { not: null }, ...owner, paymentMethod: "bkash", status: "awaiting_payment", expiresAt: { gt: now },
      ...(owner.guestHash ? { quote: { cart: { guestExpiresAt: { gt: now } } } } : {}),
      lines: { some: { reservations: { some: { status: "active" } } } },
    },
    select: {
      id: true, number: true, total: true, expiresAt: true,
      payments: {
        where: { provider: "bkash" }, take: 1, orderBy: [{ createdAt: "desc" }, { id: "asc" }],
        select: { id: true, initKey: true, checkoutUrl: true, status: true },
      },
    },
  });
}

export function beginBkashCheckout(transaction: Prisma.TransactionClient, orderId: string, amount: bigint, initKey: string) {
  return transaction.payment.create({
    data: { orderId, provider: "bkash", amount, currency: "BDT", status: "initializing", initKey },
    select: { id: true },
  });
}

export function removeUnsentBkashCheckout(transaction: Prisma.TransactionClient, id: string) {
  return transaction.payment.deleteMany({ where: { id, status: "initializing", reference: null } });
}

export function saveBkashCheckout(
  transaction: Prisma.TransactionClient, id: string, status: "pending" | "review",
  session?: { reference: string; url: string; callbackProof: string },
) {
  return transaction.payment.update({
    where: { id, status: "initializing" },
    data: { status, reference: session?.reference, callbackProof: session?.callbackProof,
      checkoutUrl: status === "pending" ? session?.url : null },
    select: { id: true },
  });
}
