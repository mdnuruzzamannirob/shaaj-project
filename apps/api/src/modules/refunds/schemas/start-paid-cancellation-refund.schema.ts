import { z } from "zod";
import { refundReason } from "./create-refund.schema.ts";

export const startPaidCancellationRefundInput = z.strictObject({
  paymentId: z.uuid().transform((value) => value.toLowerCase()),
  reason: refundReason,
});