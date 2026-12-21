import { z } from "zod";

const name = z.string().trim().min(1).max(120).transform((value) => value.replace(/\s+/gu, " "));

export const createExpenseCategory = z.strictObject({ name });
export const updateExpenseCategory = z.strictObject({ name: name.optional(), active: z.boolean().optional() })
  .refine((input) => Object.keys(input).length > 0);
