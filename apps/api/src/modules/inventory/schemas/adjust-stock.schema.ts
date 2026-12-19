import { z } from "zod";

export const stockIdInput = z.uuid().transform((id) => id.toLowerCase());

export const adjustStockInput = z.strictObject({
  stockId: stockIdInput,
  lotId: stockIdInput,
  delta: z.int().min(-2_147_483_647).max(2_147_483_647).refine((value) => value !== 0),
  reason: z.string().trim().min(1).max(500),
  verifiedCount: z.strictObject({
    reference: z.string().trim().min(1).max(120),
    quantity: z.int().min(0).max(2_147_483_647),
  }).optional(),
}).refine(({ delta, verifiedCount }) => delta > 0 ? verifiedCount !== undefined : verifiedCount === undefined);
