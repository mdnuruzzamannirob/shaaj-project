import { z } from "zod";
import { stockIdInput } from "./adjust-stock.schema.ts";

export const transferStockInput = z.strictObject({
  stockId: stockIdInput,
  targetId: stockIdInput,
  quantity: z.int().min(1).max(2_147_483_647),
  reason: z.string().trim().min(1).max(500),
}).refine(({ stockId, targetId }) => stockId !== targetId);
