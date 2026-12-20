import { createHash, randomUUID } from "node:crypto";
import type { CheckoutPolicy } from "../../../config/checkout.config.ts";
import type { PrismaClient } from "../../../generated/prisma/client.ts";
import type { CartOwner } from "../../cart/cart-owner.ts";
import type { PlaceOrderInput } from "../../checkout/schemas/place-order.schema.ts";
import { QuoteError, requireFreshCheckoutQuote } from "../../checkout/services/checkout.service.ts";
import { reserveOrderStock } from "../../inventory/services/stock-reservation.service.ts";
import { localizedProductText } from "../../products/localized-product-text.ts";

export async function placeOrder(
  prisma: PrismaClient,
  owner: CartOwner,
  key: string,
  input: PlaceOrderInput,
  policy: CheckoutPolicy,
  locale: "en" | "bn",
) {
  const scope = `checkout:order:${owner.customerId ?? owner.guestHash}`;
  const requestHash = createHash("sha256").update(JSON.stringify(input)).digest("hex");

  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${JSON.stringify(owner)}, 0))`;
    const at = new Date();
    const where = { scope_key: { scope, key } };
    const prior = await tx.idempotency.findUnique({ where });
    if (prior && prior.expiresAt > at) {
      if (prior.requestHash !== requestHash) throw new QuoteError(409);
      return prior.result;
    }
    if (prior) await tx.idempotency.delete({ where });
    const placed = await tx.order.findFirst({ where: { quoteId: input.quoteId, ...owner }, select: { id: true } });
    if (placed) throw new QuoteError(409);

    const { quote, address, breakdown } = await requireFreshCheckoutQuote(tx, owner, input.quoteId, policy);
    if (!breakdown.methods.includes(input.provider) || input.provider !== "cod") throw new QuoteError(409);
    const variants = await tx.variant.findMany({
      where: { id: { in: breakdown.lines.map(({ variantId }) => variantId) } },
      select: { id: true, options: true, product: { select: { names: true } } },
    });
    const metadata = new Map(variants.map((variant) => [variant.id, variant]));
    const lines = breakdown.lines.map(({ variantId, sku, quantity, unitPrice, discount, tax }) => {
      const variant = metadata.get(variantId);
      if (!variant || typeof variant.options !== "object" || !variant.options) throw new QuoteError(409);
      const name = localizedProductText(variant.product.names, locale);
      if (!name) throw new QuoteError(409);
      return { variantId, sku, quantity, name, options: variant.options, unitPrice: BigInt(unitPrice), discount: BigInt(discount), tax: BigInt(tax) };
    });
    const id = randomUUID();
    const order = await tx.order.create({
      data: {
        id, number: `SH-${id.toUpperCase()}`, status: "pending", riskStatus: "pending",
        quoteId: quote.id, ...owner, scopedGuestReceipt: Boolean(owner.guestHash), paymentMethod: input.provider, address,
        subtotal: BigInt(breakdown.subtotal), discount: BigInt(breakdown.discount),
        tax: BigInt(breakdown.tax), shipping: BigInt(breakdown.fee), total: quote.total,
        lines: { create: lines },
      },
      select: { id: true, number: true },
    });
    const warehouses = await tx.warehouse.findMany({ where: { active: true }, select: { id: true } });
    await reserveOrderStock(tx, order.id, warehouses.map((warehouse) => warehouse.id), null);
    if (quote.couponId) {
      await tx.redemption.create({ data: { couponId: quote.couponId, orderId: order.id, status: "committed" } });
    }
    await tx.orderEvent.create({ data: { orderId: order.id, status: "confirmed", reason: "Placed with cash on delivery" } });
    await tx.cart.update({ where: { id: quote.cartId }, data: { status: "converted" } });

    const result = {
      id: order.id, orderNumber: order.number, status: "confirmed", total: breakdown.total, riskStatus: "pending",
    };
    await tx.idempotency.create({
      data: { scope, key, requestHash, result, expiresAt: new Date(at.getTime() + 86_400_000) },
    });
    return result;
  });
}
