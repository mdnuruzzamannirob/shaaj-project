import { z } from "zod";

export const smsNotice = z.strictObject({
  userId: z.uuid(),
  eventKey: z.string().regex(/^[a-zA-Z0-9:._-]{1,160}$/),
  message: z.string().trim().min(1).max(480),
});
