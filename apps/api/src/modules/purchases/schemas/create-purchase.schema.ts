import { z } from "zod";

const lineItem = z.strictObject({
  variantId: z.uuid().transform((id) => id.toLowerCase()),
  quantity: z.int().min(1).max(2_147_483_647),
  cost: z.int().nonnegative(),
});

export const draftPurchaseInput = z.strictObject({
  supplierId: z.uuid().transform((id) => id.toLowerCase()),
  reference: z.string().trim().min(1).max(120),
  lineItems: z.array(lineItem).min(1).max(100)
    .refine((lines) => new Set(lines.map(({ variantId }) => variantId)).size === lines.length),
  status: z.literal("draft").default("draft"),
});
