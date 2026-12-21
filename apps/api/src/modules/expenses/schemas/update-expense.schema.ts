import { editableExpense } from "./create-expense.schema.ts";

export const updateExpense = editableExpense.partial().refine((input) => Object.keys(input).length > 0);
