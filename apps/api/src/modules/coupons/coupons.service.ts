import type { z } from "zod";
import type { Prisma } from "../../generated/prisma/client.ts";
import { couponRules, type couponInput } from "./schemas/coupon.schema.ts";

export type CouponEligibility =
  | { eligible: true; percent: number }
  | { eligible: false; reason: "RULES_INVALID" | "NOT_STARTED" | "EXPIRED" | "CAP_REACHED" | "MINIMUM_SUBTOTAL" };

export function checkCouponEligibility(
  coupon: { startsAt: Date; endsAt: Date; maxUses: number; rules: unknown },
  context: { at: Date; subtotal: bigint; redeemedUses: number },
): CouponEligibility {
  const rules = couponRules.safeParse(coupon.rules);
  if (!rules.success) return { eligible: false, reason: "RULES_INVALID" };
  if (context.at < coupon.startsAt) return { eligible: false, reason: "NOT_STARTED" };
  if (context.at >= coupon.endsAt) return { eligible: false, reason: "EXPIRED" };
  if (context.redeemedUses >= coupon.maxUses) return { eligible: false, reason: "CAP_REACHED" };
  if (context.subtotal < BigInt(rules.data.minimumSubtotal ?? 0)) return { eligible: false, reason: "MINIMUM_SUBTOTAL" };
  return { eligible: true, percent: rules.data.percent };
}

export async function writeCoupon(transaction: Prisma.TransactionClient, data: z.infer<typeof couponInput>, id?: string) {
  return id
    ? transaction.coupon.update({ where: { id }, data, select: { id: true } })
    : transaction.coupon.create({ data, select: { id: true } });
}
