import { z } from "zod";
import { bangladeshMobile } from "../../../common/schemas/phone.schema.ts";

export const emailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email());

export const registerSchema = z.strictObject({
  email: emailSchema,
  password: z.string().refine((password) => {
    const length = [...password].length;
    return length >= 15 && length <= 128;
  }),
  name: z.string().trim().min(1).max(120),
  phone: bangladeshMobile,
});

export type RegisterInput = z.infer<typeof registerSchema>;
