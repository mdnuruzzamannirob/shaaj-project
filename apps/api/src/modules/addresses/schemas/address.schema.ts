import { z } from "zod";
import { bangladeshMobile } from "../../../common/schemas/phone.schema.ts";

export const addressSchema = z.strictObject({
  locationId: z.uuid(),
  recipient: z.string().trim().min(1).max(120),
  phone: bangladeshMobile,
  street: z.string().trim().min(1).max(500),
  kind: z.enum(["shipping", "billing"]),
  isDefault: z.boolean(),
});

export type AddressInput = z.infer<typeof addressSchema>;
