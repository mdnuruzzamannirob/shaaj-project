import type { RequestHandler } from "express";
import type { z } from "zod";
import type { PrismaClient } from "../../../generated/prisma/client.ts";
import { orderIdempotencyKey } from "../../orders/schemas/cancel-order.schema.ts";
import { ProcurementWriteError } from "../../procurement/procurement-write.ts";
import { expenseResponse } from "../dto/expense-response.dto.ts";
import { listExpenseCategories } from "../repositories/expense-categories.repository.ts";
import { findExpense, listExpenses } from "../repositories/expenses.repository.ts";
import { createExpenseCategory, updateExpenseCategory } from "../schemas/create-expense-category.schema.ts";
import { createExpense, expenseId } from "../schemas/create-expense.schema.ts";
import { filterExpenseCategories, filterExpenses } from "../schemas/filter-expenses.schema.ts";
import { updateExpense } from "../schemas/update-expense.schema.ts";
import { createCategory, updateCategory } from "../services/expense-category.service.ts";
import { expenseAction } from "../schemas/expense-action.schema.ts";
import { applyExpenseAction, createExpenseDraft, editExpenseDraft } from "../services/expenses.service.ts";

const errors = {
  400: { error: { code: "INVALID_INPUT", message: "Check request fields" } },
  403: { error: { code: "ACCESS_DENIED", message: "Access denied" } },
  404: { error: { code: "NOT_FOUND", message: "Record unavailable" } },
  409: { error: { code: "CONFLICT", message: "Refresh before retrying" } },
};

type Actor = { userId: string; sessionId: string };

export function createAdminExpensesController(prisma: PrismaClient) {
  const categories: RequestHandler = async (request, response) => {
    const query = filterExpenseCategories.safeParse(request.query);
    if (!query.success) { response.status(400).json(errors[400]); return; }
    response.json(await listExpenseCategories(prisma, query.data));
  };

  const list: RequestHandler = async (request, response) => {
    const query = filterExpenses.safeParse(request.query);
    if (!query.success) { response.status(400).json(errors[400]); return; }
    const result = await listExpenses(prisma, query.data);
    response.json({ ...result, items: result.items.map(expenseResponse) });
  };

  const detail: RequestHandler = async (request, response) => {
    const id = expenseId.safeParse(request.params.id);
    if (!id.success) { response.status(400).json(errors[400]); return; }
    const result = await findExpense(prisma, id.data);
    if (!result) { response.status(404).json(errors[404]); return; }
    response.json(expenseResponse(result));
  };

  function write<T extends z.ZodType>(schema: T,
    mutate: (actor: Actor, key: string, data: z.output<T>, id: string) => Promise<unknown>,
    update = false,
  ): RequestHandler {
    return async (request, response) => {
      const data = schema.safeParse(request.body);
      const key = orderIdempotencyKey.safeParse(request.get("Idempotency-Key"));
      const id = expenseId.optional().safeParse(request.params.id);
      if (!data.success || !key.success || !id.success || (update && !id.data)) {
        response.status(400).json(errors[400]);
        return;
      }
      try {
        response.json(await mutate(response.locals.staffActor, key.data, data.data, id.data ?? ""));
      } catch (error) {
        if (!(error instanceof ProcurementWriteError)) throw error;
        response.status(error.status).json(errors[error.status]);
      }
    };
  }

  return {
    categories, list, detail,
    createCategory: write(createExpenseCategory, (actor, key, data) => createCategory(prisma, actor, key, data)),
    updateCategory: write(updateExpenseCategory, (actor, key, data, id) => updateCategory(prisma, actor, id, key, data), true),
    createDraft: write(createExpense, (actor, key, data) => createExpenseDraft(prisma, actor, key, data)),
    action: write(expenseAction, (actor, key, data, id) => applyExpenseAction(prisma, actor, id, key, data), true),
    updateDraft: write(updateExpense, (actor, key, data, id) => editExpenseDraft(prisma, actor, id, key, data), true),
  };
}
