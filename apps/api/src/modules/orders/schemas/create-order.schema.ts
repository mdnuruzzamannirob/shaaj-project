import { z } from "zod";

export const placeOrderInput = z.strictObject({
  quoteId: z.uuid().transform((value) => value.toLowerCase()),
  provider: z.enum(["cod", "bkash", "sslcommerz"]),
});

export type PlaceOrderInput = z.infer<typeof placeOrderInput>;
