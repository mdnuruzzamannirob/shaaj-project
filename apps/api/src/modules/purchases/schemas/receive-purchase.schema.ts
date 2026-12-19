import { z } from "zod";

const id = z.uuid().transform((value) => value.toLowerCase());

export const receivePurchaseInput = z.strictObject({
  warehouseId: id,
  lineId: id,
  quantity: z.int().min(1).max(2_147_483_647),
  reference: z.string().trim().min(1).max(120),
});
