import { z } from "zod";

export const bkashCallback = z.object({
  paymentID: z.string().min(1).max(255),
  status: z.enum(["success", "failure", "cancel"]),
  signature: z.string().min(1).max(1024),
});

export const sslcommerzIpn = z.object({
  tran_id: z.string().regex(/^[a-z0-9]{1,30}$/),
  val_id: z.string().regex(/^[A-Za-z0-9_-]{1,50}$/),
});
