import { effectivePrice } from "../../pricing/price-calculator.service.ts";
import type { findReplacementVariant } from "../exchanges.repository.ts";

type Replacement = Awaited<ReturnType<typeof findReplacementVariant>>;
export function isEqualPriceReplacement(
  line: { variantId: string; unitPrice: bigint | null; variant: { productId: string } },
  replacement: Replacement, at: Date,
) {
  return Boolean(replacement?.active && replacement.id !== line.variantId && replacement.productId === line.variant.productId
    && replacement.price && line.unitPrice !== null && effectivePrice(replacement.price, at) === line.unitPrice);
}
