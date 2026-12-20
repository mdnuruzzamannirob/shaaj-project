import type { PrismaClient } from "../../../generated/prisma/client.ts";
import type { BkashProvider } from "../../../integrations/payment/bkash/bkash.provider.ts";
import type { CartOwner } from "../../cart/cart-owner.ts";
import { lockCheckoutOrder } from "../../orders/repositories/orders.repository.ts";
import { beginBkashCheckout, findCheckoutForPayment, removeUnsentBkashCheckout, saveBkashCheckout } from "../repositories/payments.repository.ts";

export class PaymentInitError extends Error {
  readonly status: 409 | 503;

  constructor(status: 409 | 503) {
    super("Payment initiation failed");
    this.status = status;
  }
}

export async function openBkashSession(
  prisma: PrismaClient, bkash: BkashProvider, owner: CartOwner, orderId: string, key: string,
) {
  const attempt = await prisma.$transaction(async (transaction) => {
    if (!await lockCheckoutOrder(transaction, orderId)) throw new PaymentInitError(409);
    const order = await findCheckoutForPayment(transaction, orderId, owner, new Date());
    if (!order?.expiresAt || order.total === null || order.total <= 0n) throw new PaymentInitError(409);
    const existing = order.payments[0];
    if (existing) {
      if (existing.initKey !== key || existing.status !== "pending" || !existing.checkoutUrl) {
        throw new PaymentInitError(409);
      }
      return { replay: { id: existing.id, url: existing.checkoutUrl, expiresAt: order.expiresAt }, order: null };
    }
    const payment = await beginBkashCheckout(transaction, orderId, order.total, key);
    return { replay: null, payment, order: { id: order.id, number: order.number, amount: order.total, expiresAt: order.expiresAt } };
  });
  if (attempt.replay) return attempt.replay;
  const { order, payment } = attempt;

  let token: string;
  try {
    token = await bkash.accessToken();
  } catch {
    await removeUnsentBkashCheckout(prisma, payment.id);
    throw new PaymentInitError(503);
  }
  if (order.expiresAt <= new Date()) {
    await removeUnsentBkashCheckout(prisma, payment.id);
    throw new PaymentInitError(409);
  }

  try {
    const session = await bkash.openCheckout(order, token);
    const active = await prisma.$transaction(async (transaction) => {
      await lockCheckoutOrder(transaction, orderId);
      const checkout = await findCheckoutForPayment(transaction, orderId, owner, new Date());
      await saveBkashCheckout(transaction, payment.id, checkout ? "pending" : "review", session);
      return Boolean(checkout);
    });
    if (active) return { id: payment.id, url: session.url, expiresAt: order.expiresAt };
  } catch {
    // An interrupted Create Payment request may already have opened a provider session.
    await saveBkashCheckout(prisma, payment.id, "review");
    throw new PaymentInitError(503);
  }
  throw new PaymentInitError(409);
}
