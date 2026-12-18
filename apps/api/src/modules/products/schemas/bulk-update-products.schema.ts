import { z } from "zod";

export const bulkProductInput = z.strictObject({
  ids: z.array(z.uuid()).min(1).max(100)
    .refine((ids) => new Set(ids).size === ids.length)
    .transform((ids) => ids.sort()),
  featured: z.boolean(),
});
