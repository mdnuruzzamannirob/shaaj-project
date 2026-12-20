import { z } from "zod";
import { addressSchema } from "../../addresses/schemas/address.schema.ts";

export const checkoutId = z.uuid().transform((value) => value.toLowerCase());
export const inlineAddress = addressSchema.omit({ kind: true, isDefault: true }).extend({ locationId: checkoutId });
