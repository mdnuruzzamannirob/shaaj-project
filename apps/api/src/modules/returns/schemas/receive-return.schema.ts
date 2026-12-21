import { z } from "zod";
import { returnLineId } from "./create-return.schema.ts";

const reason = z.string().trim().min(1).max(500);
const count = z.int().min(0).max(2_147_483_647);

export const receiveReturnInput = z.strictObject({
  action: z.literal("receive"),
  reason,
  receivedQuantity: count.min(1),
});
export const inspectReturnInput = z.strictObject({
  action: z.literal("inspect"),
  reason,
  sellable: count,
  damaged: count,
  warehouseId: returnLineId,
});

export const recoverReturnCostInput = z.strictObject({
  action: z.literal("recover-cost"),
  reason,
});
