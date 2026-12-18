import assert from "node:assert/strict";
import { test } from "node:test";
import { checkCouponEligibility } from "../src/modules/coupons/coupons.service.ts";

const startsAt = new Date("2027-01-01T00:00:00Z");
const endsAt = new Date("2027-02-01T00:00:00Z");
const coupon = { startsAt, endsAt, maxUses: 5, rules: { percent: 10, minimumSubtotal: 2000 } };
const context = { at: startsAt, subtotal: 2000n, redeemedUses: 4 };

test("coupon eligibility applies window boundaries, minimum subtotal and committed use caps", () => {
  assert.deepEqual(checkCouponEligibility(coupon, context), { eligible: true, percent: 10 });
  assert.deepEqual(checkCouponEligibility(coupon, { ...context, at: new Date(startsAt.getTime() - 1) }),
    { eligible: false, reason: "NOT_STARTED" });
  assert.deepEqual(checkCouponEligibility(coupon, { ...context, at: endsAt }),
    { eligible: false, reason: "EXPIRED" });
  assert.deepEqual(checkCouponEligibility(coupon, { ...context, redeemedUses: 5 }),
    { eligible: false, reason: "CAP_REACHED" });
  assert.deepEqual(checkCouponEligibility(coupon, { ...context, subtotal: 1999n }),
    { eligible: false, reason: "MINIMUM_SUBTOTAL" });
  assert.deepEqual(checkCouponEligibility({ ...coupon, rules: { percent: 110 } }, context),
    { eligible: false, reason: "RULES_INVALID" });
});
