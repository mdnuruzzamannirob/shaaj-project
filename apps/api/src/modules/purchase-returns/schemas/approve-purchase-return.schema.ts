import { z } from "zod";
import { returnReason } from "./create-purchase-return.schema.ts";

const reviewPurchaseReturnInput = z.strictObject({
  action: z.enum(["approve", "reject", "cancel"]),
  reason: returnReason,
});

export const transitionPurchaseReturnInput = z.union([
  reviewPurchaseReturnInput,
  z.strictObject({
    action: z.literal("complete"),
    reason: returnReason,
    handoverReference: z.string().trim().min(1).max(250),
  }),
]);
