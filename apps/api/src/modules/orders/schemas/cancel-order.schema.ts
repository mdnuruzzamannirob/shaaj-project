import { z } from "zod";

export const orderIdempotencyKey = z.string().trim().min(1).max(100);
export const cancelOrderInput = z.strictObject({ reason: z.string().trim().min(1).max(500) });
