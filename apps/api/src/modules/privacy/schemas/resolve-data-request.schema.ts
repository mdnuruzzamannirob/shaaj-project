import { z } from "zod";

export const resolveDataRequestSchema = z.strictObject({
  action: z.enum(["approve", "reject"]),
  reason: z.string().trim().min(1).max(500),
  retentionReviewed: z.literal(true).optional(),
});
