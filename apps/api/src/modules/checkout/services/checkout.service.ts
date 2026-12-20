import { createHash } from "node:crypto";
import type { CheckoutPolicy } from "../../../config/checkout.config.ts";
import type { Prisma, PrismaClient } from "../../../generated/prisma/client.ts";
import { findCart, type CartOwner } from "../../cart/cart-owner.ts";
import { priceCartLines } from "../../cart/cart-pricing.ts";
import { findEligibleCoupon } from "../../coupons/coupon-redemption.service.ts";
import { calculateCampaignQuote } from "../../pricing/quote-totals.service.ts";
import { eligibleShippingZone } from "../../shipping/services/eligible-shipping-zone.ts";
import type { CheckoutQuoteInput } from "../schemas/create-checkout.schema.ts";

export class QuoteError extends Error {
  readonly status: 403 | 409;
  constructor(status: 403 | 409) {
    super("Checkout quote rejected");
    this.status = status;
  }
}

function paisa(amount: bigint): number {
  const value = Number(amount);
  if (!Number.isSafeInteger(value)) throw new QuoteError(409);
  return value;
}

async function quoteAddress(tx: Prisma.TransactionClient, owner: CartOwner, input: CheckoutQuoteInput) {
  if ("address" in input) return input.address;
  if (!owner.customerId) throw new QuoteError(403);
  const address = await tx.address.findFirst({
    where: { id: input.addressId, customerId: owner.customerId, kind: "shipping", deletedAt: null },
    select: { locationId: true, recipient: true, street: true, phone: true },
  });
  if (!address) throw new QuoteError(403);
  return address;
}

export async function createCheckoutQuote(
  prisma: PrismaClient,
  owner: CartOwner,
  key: string,
  input: CheckoutQuoteInput,
  policy: CheckoutPolicy,
) {
  const requestHash = createHash("sha256").update(JSON.stringify(input)).digest("hex");
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${JSON.stringify(owner)}, 0))`;
    const cart = await findCart(tx, owner);
    if (!cart) throw new QuoteError(409);

    const at = new Date();
    const scope = `${cart.id}:checkout:quote`;
    const where = { scope_key: { scope, key } };
    const prior = await tx.idempotency.findUnique({ where });
    if (prior && prior.expiresAt > at) {
      if (prior.requestHash !== requestHash) throw new QuoteError(409);
      return prior.result;
    }
    if (prior) await tx.idempotency.delete({ where });

    const address = await quoteAddress(tx, owner, input);
    const zoneId = await eligibleShippingZone(tx, address.locationId);
    if (!zoneId) throw new QuoteError(409);
    const method = await tx.shippingMethod.findFirst({
      where: { id: input.methodId, zoneId, active: true },
      select: { id: true, fee: true, name: true, carrier: true },
    });
    if (!method) throw new QuoteError(409);

    const lines = await priceCartLines(tx, cart.id, at);
    if (!lines.length) throw new QuoteError(409);
    const priced = lines.map(({ id, variantId, quantity, unitPrice, sku, productId, available, onSale }) => {
      if (!available || unitPrice === null || !sku || !productId) throw new QuoteError(409);
      return {
        id, variantId, quantity, unitPrice, sku, productId, amount: unitPrice * BigInt(quantity),
        discountEligible: policy.allowCouponOnSale || !onSale,
      };
    });
    const eligibleSubtotal = priced.reduce((sum, line) => line.discountEligible ? sum + line.amount : sum, 0n);
    const appliedCoupon = input.couponCode && eligibleSubtotal > 0n
      ? await findEligibleCoupon(tx, input.couponCode, at, eligibleSubtotal)
      : null;
    const coupon = input.couponCode ? { code: input.couponCode, applied: appliedCoupon !== null } : null;
    const totals = calculateCampaignQuote({
      lines: priced, shipping: method.fee,
      taxRateBp: policy.taxRateBp, rounding: policy.rounding, at,
      campaign: appliedCoupon ? { ...appliedCoupon, minimumSubtotal: 0n } : undefined,
    });
    if (totals.total > policy.codMaximum) throw new QuoteError(409);

    const expiresAt = new Date(at.getTime() + policy.quoteSeconds * 1000);
    const methods = ["cod"];
    const amounts = {
      subtotal: paisa(totals.subtotal), discount: paisa(totals.discounts),
      tax: paisa(totals.tax), fee: paisa(totals.shipping), total: paisa(totals.total),
    };
    const quote = await tx.quote.create({
      data: {
        cartId: cart.id, methodId: method.id, couponId: appliedCoupon?.id, address, expiresAt, total: totals.total,
        breakdown: {
          ...amounts, methods, coupon,
          shipping: { name: method.name, carrier: method.carrier },
          taxPolicy: { rateBp: policy.taxRateBp, rounding: policy.rounding },
          lines: totals.lines.map((line, index) => {
            const item = priced[index];
            return {
              lineId: line.id, variantId: item.variantId, productId: item.productId,
              sku: item.sku, quantity: item.quantity, unitPrice: paisa(item.unitPrice),
              subtotal: paisa(line.subtotal), discount: paisa(line.discount), tax: paisa(line.tax),
            };
          }),
        },
      },
      select: { id: true },
    });
    const result = { id: quote.id, ...amounts, expiresAt: expiresAt.toISOString(), methods, ...(coupon ? { coupon } : {}) };
    await tx.idempotency.create({
      data: { scope, key, requestHash, result, expiresAt: new Date(at.getTime() + 86_400_000) },
    });
    return result;
  });
}
