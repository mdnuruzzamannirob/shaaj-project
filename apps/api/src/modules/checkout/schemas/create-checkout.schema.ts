import { z } from "zod";
import { addressSchema } from "../../addresses/schemas/address.schema.ts";
import { couponCode } from "../../coupons/schemas/coupon.schema.ts";

const id = z.uuid().transform((value) => value.toLowerCase());
export const inlineAddress = addressSchema.omit({ kind: true, isDefault: true }).extend({ locationId: id });

const shared = { methodId: id, couponCode: couponCode.optional() };

export const checkoutQuoteInput = z.union([
  z.strictObject({ ...shared, address: inlineAddress }),
  z.strictObject({ ...shared, addressId: id }),
]);

export type CheckoutQuoteInput = z.infer<typeof checkoutQuoteInput>;
