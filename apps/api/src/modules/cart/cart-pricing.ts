import type { Prisma } from "../../generated/prisma/client.ts";
import { effectivePrice } from "../pricing/price-calculator.service.ts";
import { publicProduct } from "../products/services/publication.service.ts";

export async function priceCartLines(tx: Prisma.TransactionClient, cartId: string, at: Date) {
  const cart = await tx.cart.findUniqueOrThrow({
    where: { id: cartId },
    select: { id: true, lines: { select: { id: true, variantId: true, quantity: true }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] } },
  });
  const variants = await tx.variant.findMany({
    where: { id: { in: cart.lines.map((line) => line.variantId) }, active: true, price: { isNot: null }, product: publicProduct(at) },
    select: { id: true, sku: true, productId: true, price: { select: { regular: true, sale: true, startsAt: true, endsAt: true } }, stock: { where: { warehouse: { active: true } }, select: { onHand: true, reserved: true } } },
  });
  const byId = new Map(variants.map((variant) => [variant.id, variant]));
  return cart.lines.map(({ id, variantId, quantity }) => {
    const variant = byId.get(variantId);
    const availableUnits = variant?.stock.reduce((sum, stock) => sum + stock.onHand - stock.reserved, 0) ?? 0;
    const unitPrice = variant?.price ? effectivePrice(variant.price, at) : null;
    return {
      onSale: unitPrice !== null && variant?.price?.regular !== unitPrice,
      id, variantId, quantity, unitPrice, sku: variant?.sku, productId: variant?.productId,
      available: unitPrice !== null && quantity <= 999 && availableUnits >= quantity,
    };
  });
}
