import type { Prisma } from "../../generated/prisma/client.ts";
import { checkCouponEligibility } from "./coupons.service.ts";

export async function findEligibleCoupon(
  tx: Prisma.TransactionClient,
  code: string,
  at: Date,
  subtotal: bigint,
) {
  const coupon = await tx.coupon.findUnique({ where: { code } });
  if (!coupon) return null;
  const redeemedUses = await tx.redemption.count({ where: { couponId: coupon.id, status: "committed" } });
  const eligibility = checkCouponEligibility(coupon, { at, subtotal, redeemedUses });
  if (!eligibility.eligible) return null;
  return { id: coupon.id, startsAt: coupon.startsAt, endsAt: coupon.endsAt, rateBp: eligibility.percent * 100 };
}
