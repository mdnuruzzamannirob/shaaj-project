import { z } from "zod";
import { refundReason } from "./create-refund.schema.ts";

const money = z.int().nonnegative();
const components = { merchandiseCredit: money, shippingCredit: money, taxCredit: money };
const reference = z.string().trim().regex(/^[A-Za-z0-9_-]{1,120}$/);

export const refundActionInput = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("approve"), reason: refundReason, ...components }),
  z.strictObject({ action: z.literal("reject"), reason: refundReason }),
  z.strictObject({ action: z.literal("process"), reason: refundReason }),
  z.strictObject({ action: z.literal("verify"), reason: refundReason, reference, sourceReference: reference, ...components }),
]);
