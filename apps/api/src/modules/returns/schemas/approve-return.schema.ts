import { z } from "zod";
export const reviewReturnInput = z.strictObject({
  action: z.enum(["approve", "reject"]),
  reason: z.string().trim().min(1).max(500),
});
