import { createHash, randomUUID } from "node:crypto";
import type { PrismaClient } from "../../../generated/prisma/client.ts";
import type { BkashProvider } from "../../../integrations/payment/bkash/bkash.provider.ts";
import type { SslcommerzProvider } from "../../../integrations/payment/sslcommerz/sslcommerz.provider.ts";
import { isSslcommerzAmount } from "../../../integrations/payment/sslcommerz/sslcommerz.types.ts";
import type { CartOwner } from "../../cart/cart-owner.ts";
import { lockCheckoutOrder } from "../../orders/repositories/orders.repository.ts";
import { beginHostedCheckout, findCheckoutForPayment, removeUnsentCheckout, saveHostedCheckout } from "../repositories/payments.repository.ts";
import type { InitiatePaymentInput } from "../schemas/initiate-payment.schema.ts";

export interface PaymentGateways {
  bkash?: BkashProvider;
  sslcommerz?: SslcommerzProvider;
}

type StartCheckout = (
  order: { id: string; number: string; amount: bigint; quantity: number }, reference: string,
) => Promise<{ reference: string; url: string; callbackProof?: string; gatewaySessionKey?: string }>;

export class PaymentInitError extends Error {
  readonly status: 409 | 503;

  constructor(status: 409 | 503) {
    super("Payment initiation failed");
    this.status = status;
  }
}

export async function openPaymentSession(
  prisma: PrismaClient, gateways: PaymentGateways, owner: CartOwner, input: InitiatePaymentInput, key: string,
) {
  const { provider, orderId } = input;
  const gateway = gateways[provider];
  if (!gateway) throw new PaymentInitError(503);
  const requestKey = input.provider === "sslcommerz"
    ? `${key}:${createHash("sha256").update(JSON.stringify(input.billing)).digest("hex")}` : key;
  const attempt = await prisma.$transaction(async (transaction) => {
    if (!await lockCheckoutOrder(transaction, orderId)) throw new PaymentInitError(409);
    const order = await findCheckoutForPayment(transaction, orderId, provider, owner, new Date());
    if (!order?.expiresAt || order.total === null || order.total <= 0n) throw new PaymentInitError(409);
    if (provider === "sslcommerz" && !isSslcommerzAmount(order.total)) throw new PaymentInitError(409);
    const existing = order.payments[0];
    if (existing) {
      if (existing.initKey !== requestKey || existing.status !== "pending" || !existing.checkoutUrl) {
        throw new PaymentInitError(409);
      }
      return { replay: { id: existing.id, url: existing.checkoutUrl, expiresAt: order.expiresAt }, order: null };
    }
    const id = randomUUID();
    // Encode all UUID bits within the gateway's 30-character transaction ID limit.
    const reference = provider === "sslcommerz" ? BigInt(`0x${id.replaceAll("-", "")}`).toString(36) : null;
    const payment = await beginHostedCheckout(transaction, { id, orderId, amount: order.total, provider, reference, initKey: requestKey });
    const quantity = order.lines.reduce((total, line) => total + line.quantity, 0);
    return { replay: null, payment, reference, order: {
      id: order.id, number: order.number, amount: order.total, expiresAt: order.expiresAt, quantity,
    } };
  });
  if (attempt.replay) return attempt.replay;
  const { order, payment } = attempt;

  let openCheckout: StartCheckout;
  try {
    if (input.provider === "bkash" && gateways.bkash) {
      const bkash = gateways.bkash;
      const token = await bkash.accessToken();
      openCheckout = (order) => bkash.openCheckout(order, token);
    } else if (input.provider === "sslcommerz" && gateways.sslcommerz) {
      const sslcommerz = gateways.sslcommerz;
      openCheckout = (order, reference) => sslcommerz.openCheckout({ ...order, reference }, input.billing);
    } else {
      throw new PaymentInitError(503);
    }
  } catch {
    await removeUnsentCheckout(prisma, payment.id);
    throw new PaymentInitError(503);
  }
  if (order.expiresAt <= new Date()) {
    await removeUnsentCheckout(prisma, payment.id);
    throw new PaymentInitError(409);
  }

  try {
    const session = await openCheckout(order, attempt.reference ?? "");
    const active = await prisma.$transaction(async (transaction) => {
      await lockCheckoutOrder(transaction, orderId);
      const checkout = await findCheckoutForPayment(transaction, orderId, provider, owner, new Date());
      await saveHostedCheckout(transaction, payment.id, checkout ? "pending" : "review", session);
      return Boolean(checkout);
    });
    if (active) return { id: payment.id, url: session.url, expiresAt: order.expiresAt };
  } catch {
    // An interrupted Create Payment request may already have opened a provider session.
    await saveHostedCheckout(prisma, payment.id, "review");
    throw new PaymentInitError(503);
  }
  throw new PaymentInitError(409);
}
