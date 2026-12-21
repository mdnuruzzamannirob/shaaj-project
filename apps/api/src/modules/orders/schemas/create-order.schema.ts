import { z } from "zod";

import { visitKey } from "../../analytics/schemas/record-visit.schema.ts";

export const placeOrderInput = z.strictObject({
  quoteId: z.uuid().transform((value) => value.toLowerCase()),
  visitKey: visitKey.optional(),
  provider: z.enum(["cod", "bkash", "sslcommerz"]),
});

export type PlaceOrderInput = z.infer<typeof placeOrderInput>;
