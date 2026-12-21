import { z } from "zod";

export const returnLineId = z.uuid().transform((value) => value.toLowerCase());
export const createReturnInput = z.strictObject({
  lineId: returnLineId,
  quantity: z.int().min(1).max(2_147_483_647),
  reason: z.string().trim().min(1).max(500),
});
