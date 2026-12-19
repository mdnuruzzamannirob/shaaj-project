import { z } from "zod";
import { returnReason } from "./create-purchase-return.schema.ts";

export const transitionPurchaseReturnInput = z.strictObject({
  action: z.enum(["approve", "reject", "cancel"]),
  reason: returnReason,
});
