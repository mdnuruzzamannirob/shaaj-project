import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import type { CheckoutPolicy } from "../../../config/checkout.config.ts";
import type { Prisma, PrismaClient } from "../../../generated/prisma/client.ts";
import { isSslcommerzAmount } from "../../../integrations/payment/sslcommerz/sslcommerz.types.ts";
import { priceCartLines } from "../../cart/cart-calculator.service.ts";
import type { CartOwner } from "../../cart/cart-owner.ts";
import { findCart } from "../../cart/cart.repository.ts";
import { findEligibleCoupon } from "../../coupons/coupon-redemption.service.ts";
import { couponCode } from "../../coupons/schemas/coupon.schema.ts";
import { calculateCampaignQuote } from "../../pricing/quote-totals.service.ts";
import { eligibleShippingZone } from "../../shipping/services/eligible-shipping-zone.ts";
import { createQuoteRecord, findCartQuote, findQuoteMethod, findShippingAddress, lockQuoteCoupon } from "../checkout.repository.ts";
import { inlineAddress, type CheckoutQuoteInput } from "../schemas/create-checkout.schema.ts";

const storedCoupon = z.object({ coupon: z.object({ code: couponCode }).nullish() });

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
  const address = await findShippingAddress(tx, owner.customerId, input.addressId);
  if (!address) throw new QuoteError(403);
  return address;
}

async function priceQuote(
  tx: Prisma.TransactionClient,
  cartId: string,
  methodId: string,
  locationId: string,
  code: string | undefined,
  policy: CheckoutPolicy,
  at: Date,
) {
  const zoneId = await eligibleShippingZone(tx, locationId);
  if (!zoneId) throw new QuoteError(409);
  const method = await findQuoteMethod(tx, methodId, zoneId);
  if (!method) throw new QuoteError(409);

  const lines = await priceCartLines(tx, cartId, at);
  if (!lines.length) throw new QuoteError(409);
  const priced = lines.map(({ id, variantId, quantity, unitPrice, sku, productId, available, onSale }) => {
    if (!available || unitPrice === null || !sku || !productId) throw new QuoteError(409);
    return {
      id, variantId, quantity, unitPrice, sku, productId, amount: unitPrice * BigInt(quantity),
      discountEligible: policy.allowCouponOnSale || !onSale,
    };
  });
  const eligibleSubtotal = priced.reduce((sum, line) => line.discountEligible ? sum + line.amount : sum, 0n);
  const appliedCoupon = code && eligibleSubtotal > 0n
    ? await findEligibleCoupon(tx, code, at, eligibleSubtotal)
    : null;
  const coupon = code ? { code, applied: appliedCoupon !== null } : null;
  const totals = calculateCampaignQuote({
    lines: priced, shipping: method.fee,
    taxRateBp: policy.taxRateBp, rounding: policy.rounding, at,
    campaign: appliedCoupon ? { ...appliedCoupon, minimumSubtotal: 0n } : undefined,
  });
  const methods = [];
  if (totals.total <= policy.codMaximum) methods.push("cod");
  if (policy.bkashHoldSeconds && totals.total > 0n) methods.push("bkash");
  if (policy.sslcommerzHoldSeconds && isSslcommerzAmount(totals.total)) methods.push("sslcommerz");
  if (!methods.length) throw new QuoteError(409);
  const amounts = {
    subtotal: paisa(totals.subtotal), discount: paisa(totals.discounts),
    tax: paisa(totals.tax), fee: paisa(totals.shipping), total: paisa(totals.total),
  };
  const breakdown = {
    ...amounts, methods, ...(coupon ? { coupon } : {}),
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
  };
  return { amounts, methods, coupon, breakdown, couponId: appliedCoupon?.id ?? null, total: totals.total };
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
    const priced = await priceQuote(tx, cart.id, input.methodId, address.locationId, input.couponCode, policy, at);
    const expiresAt = new Date(at.getTime() + policy.quoteSeconds * 1000);
    const quote = await createQuoteRecord(tx, {
      cartId: cart.id, methodId: input.methodId, couponId: priced.couponId, address, expiresAt,
      total: priced.total, breakdown: priced.breakdown,
    });
    const result = {
      id: quote.id, ...priced.amounts, expiresAt: expiresAt.toISOString(), methods: priced.methods,
      ...(priced.coupon ? { coupon: priced.coupon } : {}),
    };
    await tx.idempotency.create({
      data: { scope, key, requestHash, result, expiresAt: new Date(at.getTime() + 86_400_000) },
    });
    return result;
  });
}

export async function requireFreshCheckoutQuote(
  tx: Prisma.TransactionClient,
  owner: CartOwner,
  quoteId: string,
  policy: CheckoutPolicy,
) {
  await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${JSON.stringify(owner)}, 0))`;
  const cart = await findCart(tx, owner);
  if (!cart) throw new QuoteError(403);
  const quote = await findCartQuote(tx, quoteId, cart.id);
  if (!quote) throw new QuoteError(403);
  if (quote.couponId) {
    await lockQuoteCoupon(tx, quote.couponId);
  }
  const at = new Date();
  if (quote.expiresAt <= at) throw new QuoteError(409);

  const address = inlineAddress.safeParse(quote.address);
  const parsedCoupon = storedCoupon.safeParse(quote.breakdown);
  if (!address.success || !parsedCoupon.success) throw new QuoteError(409);

  const current = await priceQuote(
    tx, cart.id, quote.methodId, address.data.locationId, parsedCoupon.data.coupon?.code, policy, at,
  );
  // Quotes created before coupon support may omit the coupon key or store a null.
  const previous = quote.breakdown as Prisma.JsonObject;
  const { coupon, ...breakdown } = previous;
  const normalized = coupon == null ? breakdown : previous;
  if (quote.expiresAt <= new Date() || quote.total !== current.total || quote.couponId !== current.couponId ||
    !isDeepStrictEqual(normalized, current.breakdown)) {
    throw new QuoteError(409);
  }
  return { quote, address: address.data, breakdown: current.breakdown };
}
