import { z } from "zod";

export const emailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email());

export const registerSchema = z.strictObject({
  email: emailSchema,
  password: z.string().refine((password) => {
    const length = [...password].length;
    return length >= 15 && length <= 128;
  }),
  name: z.string().trim().min(1).max(120),
  phone: z.string().trim().regex(/^(?:\+880|0)1[3-9]\d{8}$/).transform(
    (phone) => (phone.startsWith("+880") ? phone : `+88${phone}`),
  ),
});

export type RegisterInput = z.infer<typeof registerSchema>;
