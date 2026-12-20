import { z } from "zod";
import { bangladeshMobile } from "../../../common/schemas/phone.schema.ts";
import { orderIdSchema } from "../../orders/schemas/filter-orders.schema.ts";

const field = z.string().trim().min(1).max(50);
export const initiatePaymentInput = z.discriminatedUnion("provider", [
  z.strictObject({ orderId: orderIdSchema, provider: z.literal("bkash") }),
  z.strictObject({
    orderId: orderIdSchema,
    provider: z.literal("sslcommerz"),
    billing: z.strictObject({
      name: field, email: z.string().trim().pipe(z.email().max(50)), address: field, city: field,
      postcode: z.string().trim().regex(/^\d{4}$/), phone: bangladeshMobile,
    }),
  }),
]);

export type InitiatePaymentInput = z.infer<typeof initiatePaymentInput>;
