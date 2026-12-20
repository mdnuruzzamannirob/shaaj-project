import { z } from "zod";
import { addressSchema } from "../../addresses/schemas/address.schema.ts";

const id = z.uuid().transform((value) => value.toLowerCase());
const inlineAddress = addressSchema.omit({ kind: true, isDefault: true }).extend({ locationId: id });

export const checkoutQuoteInput = z.union([
  z.strictObject({ methodId: id, address: inlineAddress }),
  z.strictObject({ methodId: id, addressId: id }),
]);

export type CheckoutQuoteInput = z.infer<typeof checkoutQuoteInput>;
