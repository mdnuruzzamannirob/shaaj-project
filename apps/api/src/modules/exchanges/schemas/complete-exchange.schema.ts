import { z } from "zod";

export const dispatchExchangeInput = z.strictObject({
  action: z.literal("dispatch"),
  reason: z.string().trim().min(1).max(500),
  tracking: z.string().trim().min(1).max(120),
  evidenceReference: z.string().trim().min(1).max(250),
});
