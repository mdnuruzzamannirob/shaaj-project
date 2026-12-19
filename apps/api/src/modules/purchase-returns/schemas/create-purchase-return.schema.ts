import { z } from "zod";

export const returnId = z.uuid().transform((id) => id.toLowerCase());
export const returnReason = z.string().trim().min(1).max(500);
export const returnCondition = z.enum(["sellable", "quarantine", "damaged"]);

const line = z.strictObject({
  lotId: returnId, condition: returnCondition, quantity: z.int().min(1).max(2_147_483_647),
});

export const createPurchaseReturnInput = z.strictObject({
  supplierId: returnId,
  reason: returnReason,
  lines: z.array(line).min(1).max(100).refine((lines) =>
    new Set(lines.map(({ lotId, condition }) => `${lotId}:${condition}`)).size === lines.length),
});
