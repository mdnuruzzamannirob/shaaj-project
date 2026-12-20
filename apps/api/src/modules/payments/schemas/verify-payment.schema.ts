import { z } from "zod";

export const bkashCallback = z.object({
  paymentID: z.string().min(1).max(255),
  status: z.enum(["success", "failure", "cancel"]),
  signature: z.string().min(1).max(1024),
});
