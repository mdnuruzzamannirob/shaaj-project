import { z } from "zod";

export const expenseAction = z.strictObject({
  action: z.enum(["post", "reverse"]),
  reason: z.string().trim().min(1).max(500),
});
