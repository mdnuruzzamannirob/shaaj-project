import { z } from "zod";
import { ledgerPaisa } from "../../supplier-payables/schemas/record-supplier-invoice.schema.ts";

export const expenseId = z.uuid().transform((value) => value.toLowerCase());
export const expenseDate = z.iso.date().refine((date) => !date.startsWith("0000"));

export const editableExpense = z.strictObject({
  categoryId: expenseId,
  amount: ledgerPaisa.refine((value) => value !== "0"),
  description: z.string().trim().min(1).max(500),
  reference: z.string().trim().min(1).max(120),
  incurredAt: expenseDate,
});
export const createExpense = editableExpense.extend({ reversesId: expenseId.optional() });
