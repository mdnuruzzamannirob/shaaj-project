import { z } from "zod";
import { stockIdInput } from "./adjust-stock.schema.ts";

export const damagedStockActionInput = z.strictObject({
  lotId: stockIdInput,
  action: z.enum(["damage", "dispose"]),
  quantity: z.int().min(1).max(2_147_483_647),
  reason: z.string().trim().min(1).max(500),
});
