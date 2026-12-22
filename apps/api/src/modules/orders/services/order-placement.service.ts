import { linkVisitToOrder } from "../../analytics/analytics.repository.ts";
import { queueOrderNotice } from "../../notifications/services/notifications.service.ts";
import { createHash, randomUUID } from "node:crypto";
import type { CheckoutPolicy } from "../../../config/checkout.config.ts";
import type { PrismaClient } from "../../../generated/prisma/client.ts";
import type { CartOwner } from "../../cart/cart-owner.ts";
import { QuoteError, requireFreshCheckoutQuote } from "../../checkout/services/checkout.service.ts";
import { reserveOrderStock } from "../../inventory/services/stock-reservation.service.ts";
import { assessOrderRisk } from "../../fraud-prevention/services/order-risk.service.ts";
import { createCodCollection } from "../../payments/repositories/payments.repository.ts";
import { localizedProductText } from "../../products/localized-product-text.ts";
import { findActiveOrderCustomer, findPlacedOrder, readOrderLineMetadata, recordPlacedOrder, writeOrderSnapshot } from "../repositories/orders.repository.ts";
import type { PlaceOrderInput } from "../schemas/create-order.schema.ts";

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
    if (owner.customerId && !await findActiveOrderCustomer(tx, owner.customerId)) throw new QuoteError(403);
    const at = new Date();
    const where = { scope_key: { scope, key } };
    const prior = await tx.idempotency.findUnique({ where });
    if (prior && prior.expiresAt > at) {
      if (prior.requestHash !== requestHash) throw new QuoteError(409);
      return prior.result;
    }
    if (prior) await tx.idempotency.delete({ where });
    const placed = await findPlacedOrder(tx, input.quoteId, owner);
    if (placed) throw new QuoteError(409);

    const { quote, address, breakdown } = await requireFreshCheckoutQuote(tx, owner, input.quoteId, policy);
    if (!breakdown.methods.includes(input.provider)) throw new QuoteError(409);
    const cod = input.provider === "cod";
    const holdSeconds = input.provider === "bkash" ? policy.bkashHoldSeconds
      : input.provider === "sslcommerz" ? policy.sslcommerzHoldSeconds : undefined;
    if (!cod && !holdSeconds) throw new QuoteError(409);
    const variants = await readOrderLineMetadata(tx, breakdown.lines.map(({ variantId }) => variantId));
    const metadata = new Map(variants.map((variant) => [variant.id, variant]));
    const lines = breakdown.lines.map(({ variantId, sku, quantity, unitPrice, discount, tax }) => {
      const variant = metadata.get(variantId);
      if (!variant || typeof variant.options !== "object" || !variant.options) throw new QuoteError(409);
      const name = localizedProductText(variant.product.names, locale);
      if (!name) throw new QuoteError(409);
      return { variantId, sku, quantity, name, options: variant.options, unitPrice: BigInt(unitPrice), discount: BigInt(discount), tax: BigInt(tax) };
    });
    const id = randomUUID();
    const order = await writeOrderSnapshot(tx, {
      id, number: `SH-${id.toUpperCase()}`, status: "pending", riskStatus: "pending",
      quoteId: quote.id, ...owner, scopedGuestReceipt: Boolean(owner.guestHash), paymentMethod: input.provider, address,
      subtotal: BigInt(breakdown.subtotal), discount: BigInt(breakdown.discount),
      tax: BigInt(breakdown.tax), shipping: BigInt(breakdown.fee), total: quote.total,
      lines: { create: lines },
    });
    const warehouses = await tx.warehouse.findMany({ where: { active: true }, select: { id: true } });
    const warehouseIds = warehouses.map((warehouse) => warehouse.id);
    if (holdSeconds) {
      await reserveOrderStock(tx, order.id, warehouseIds, holdSeconds);
    } else {
      await reserveOrderStock(tx, order.id, warehouseIds, null);
      await createCodCollection(tx, order.id, quote.total);
    }
    const riskStatus = await assessOrderRisk(tx, {
      id: order.id, customerId: owner.customerId, paymentMethod: input.provider, total: quote.total,
      units: lines.reduce((count, line) => count + line.quantity, 0),
    }, at);
    const status = cod ? "confirmed" : "awaiting_payment";
    await recordPlacedOrder(tx, order.id, quote.cartId, quote.couponId, status);
    if (input.visitKey) await linkVisitToOrder(tx, input.visitKey, order.id);
    await queueOrderNotice(tx, "order.placed", order.id);

    const result = {
      id: order.id, orderNumber: order.number, status, total: breakdown.total, riskStatus,
    };
    await tx.idempotency.create({
      data: { scope, key, requestHash, result, expiresAt: new Date(at.getTime() + 86_400_000) },
    });
    return result;
  });
}
