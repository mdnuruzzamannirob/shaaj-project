import { z } from "zod";
import { couponCode } from "../../coupons/schemas/coupon.schema.ts";
import { checkoutId as id, inlineAddress } from "./checkout-address.schema.ts";
export { inlineAddress } from "./checkout-address.schema.ts";

const shared = { methodId: id, couponCode: couponCode.optional() };

export const checkoutQuoteInput = z.union([
  z.strictObject({ ...shared, address: inlineAddress }),
  z.strictObject({ ...shared, addressId: id }),
]);

export type CheckoutQuoteInput = z.infer<typeof checkoutQuoteInput>;
