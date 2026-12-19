import { z } from "zod";

export const createSupplierInput = z.strictObject({
  name: z.string().trim().min(1).max(160),
  phone: z.string().trim().regex(/^\+[1-9]\d{6,14}$/),
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
  active: z.boolean(),
});
