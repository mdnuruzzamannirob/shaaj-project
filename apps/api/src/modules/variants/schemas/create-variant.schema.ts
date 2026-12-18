import { z } from "zod";
import { attributeChoice } from "../../attributes/schemas/create-attribute.schema.ts";

export const variantOptions = z.strictObject({ size: attributeChoice, color: attributeChoice });

export const variantInput = z.strictObject({
  productId: z.uuid(),
  sku: z.string().trim().toUpperCase().regex(/^[A-Z0-9]+(?:[-_][A-Z0-9]+)*$/).max(80).optional(),
  options: variantOptions,
  active: z.boolean().default(true),
});
