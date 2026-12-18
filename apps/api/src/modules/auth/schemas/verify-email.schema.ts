import { z } from "zod";
import { emailSchema } from "./register.schema.ts";

export const verifyEmailSchema = z.strictObject({
  token: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
});

export const resendVerificationSchema = z.strictObject({ email: emailSchema });
