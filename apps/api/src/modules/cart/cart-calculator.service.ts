import type { Prisma } from "../../generated/prisma/client.ts";
import { effectivePrice } from "../pricing/price-calculator.service.ts";
import { loadCartPricingRows } from "./cart.repository.ts";

export async function priceCartLines(tx: Prisma.TransactionClient, cartId: string, at: Date) {
  const { cart, variants } = await loadCartPricingRows(tx, cartId, at);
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
