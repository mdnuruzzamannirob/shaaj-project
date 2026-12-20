import { z } from "zod";

const integer = z.string().regex(/^\d+$/).transform(Number);
const checkoutPolicy = z.object({
  CHECKOUT_TAX_RATE_BP: integer.pipe(z.int().min(0).max(10_000)),
  CHECKOUT_TAX_ROUNDING: z.enum(["down", "half-up"]),
  CHECKOUT_COD_MAX_PAISA: integer.pipe(z.int().positive()),
  CHECKOUT_ALLOW_COUPON_ON_SALE: z.enum(["true", "false"]).optional().default("false"),
  CHECKOUT_QUOTE_SECONDS: integer.pipe(z.int().min(1).max(3600)).optional().default(900),
});

export function loadCheckoutPolicy(env: NodeJS.ProcessEnv) {
  const result = checkoutPolicy.safeParse(env);
  if (!result.success) return undefined;
  return {
    taxRateBp: result.data.CHECKOUT_TAX_RATE_BP,
    rounding: result.data.CHECKOUT_TAX_ROUNDING,
    codMaximum: BigInt(result.data.CHECKOUT_COD_MAX_PAISA),
    allowCouponOnSale: result.data.CHECKOUT_ALLOW_COUPON_ON_SALE === "true",
    quoteSeconds: result.data.CHECKOUT_QUOTE_SECONDS,
  };
}

export type CheckoutPolicy = NonNullable<ReturnType<typeof loadCheckoutPolicy>> & {
  bkashHoldSeconds?: number;
  sslcommerzHoldSeconds?: number;
};
