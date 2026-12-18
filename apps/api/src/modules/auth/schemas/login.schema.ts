import { z } from "zod";
import { emailSchema } from "./register.schema.ts";

export const loginSchema = z.strictObject({
  email: emailSchema,
  password: z.string().min(1).max(256),
});
