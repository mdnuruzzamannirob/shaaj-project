import { z } from "zod";

export const createTicketInput = z.strictObject({
  subject: z.string().trim().min(1).max(160).refine((value) => !value.includes("\0")),
  body: z.string().trim().min(1).max(4000).refine((value) => !value.includes("\0")),
  orderId: z.uuid().transform((value) => value.toLowerCase()).optional(),
});
