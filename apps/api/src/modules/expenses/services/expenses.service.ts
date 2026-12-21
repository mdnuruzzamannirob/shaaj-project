import type { z } from "zod";
import type { PrismaClient } from "../../../generated/prisma/client.ts";
import { ProcurementWriteError, writeProcurement } from "../../procurement/procurement-write.ts";
import { findActiveExpenseCategory } from "../repositories/expense-categories.repository.ts";
import { insertExpense, editExpense, lockExpense } from "../repositories/expenses.repository.ts";
import type { createExpense } from "../schemas/create-expense.schema.ts";
import type { updateExpense } from "../schemas/update-expense.schema.ts";

type Actor = { userId: string; sessionId: string };

export function createExpenseDraft(prisma: PrismaClient, actor: Actor, key: string, data: z.infer<typeof createExpense>) {
  return writeProcurement(prisma, actor, key, {
    collection: "expenses", operation: "create", action: "expense.create", data,
  }, async (tx) => {
    const { amount, incurredAt, reversesId, ...fields } = data;
    if (reversesId && (await lockExpense(tx, reversesId))?.status !== "reversed") throw new ProcurementWriteError(409);
    if (!(await findActiveExpenseCategory(tx, fields.categoryId)).length) throw new ProcurementWriteError(409);
    return insertExpense(tx, { ...fields, amount: BigInt(amount), incurredAt: new Date(incurredAt), actorId: actor.userId,
      correctedFromId: reversesId });
  });
}

export function editExpenseDraft(prisma: PrismaClient, actor: Actor, id: string, key: string, data: z.infer<typeof updateExpense>) {
  return writeProcurement(prisma, actor, key, {
    collection: "expenses", operation: "update", action: "expense.update", id, data,
  }, async (tx) => {
    const current = await lockExpense(tx, id);
    if (!current) throw new ProcurementWriteError(404);
    if (current.status !== "draft") throw new ProcurementWriteError(409);
    const { amount, incurredAt, ...fields } = data;
    if (fields.categoryId && fields.categoryId !== current.categoryId && !(await findActiveExpenseCategory(tx, fields.categoryId)).length) {
      throw new ProcurementWriteError(409);
    }
    return editExpense(tx, id, { ...fields, amount: amount === undefined ? undefined : BigInt(amount),
      incurredAt: incurredAt === undefined ? undefined : new Date(incurredAt) });
  });
}
