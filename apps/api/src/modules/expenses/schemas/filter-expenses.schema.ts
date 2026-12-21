import { z } from "zod";
import { searchablePagination } from "../../../common/schemas/pagination.schema.ts";
import { expenseDate, expenseId } from "./create-expense.schema.ts";

export const filterExpenseCategories = searchablePagination.extend({
  active: z.enum(["true", "false"]).transform((value) => value === "true").optional(),
});
export const filterExpenses = searchablePagination.omit({ q: true }).extend({
  categoryId: expenseId.optional(),
  status: z.enum(["draft", "posted", "reversed"]).optional(),
  from: expenseDate.optional(),
  to: expenseDate.optional(),
}).refine(({ from, to }) => !from || !to || from <= to);

export type ExpenseCategoryFilter = z.infer<typeof filterExpenseCategories>;
export type ExpenseFilter = z.infer<typeof filterExpenses>;
