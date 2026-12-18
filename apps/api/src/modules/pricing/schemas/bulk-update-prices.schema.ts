import { z } from "zod";
import { paisa } from "./update-price.schema.ts";

export const priceBatchInput = z.strictObject({
  ids: z.array(z.uuid()).min(1).max(100)
    .refine((ids) => new Set(ids).size === ids.length)
    .transform((ids) => ids.sort()),
  regular: paisa,
});
