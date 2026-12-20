import { z } from "zod";
import { orderIdSchema } from "../../orders/schemas/filter-orders.schema.ts";

export const initiatePaymentInput = z.strictObject({
  orderId: orderIdSchema,
  provider: z.literal("bkash"),
});
