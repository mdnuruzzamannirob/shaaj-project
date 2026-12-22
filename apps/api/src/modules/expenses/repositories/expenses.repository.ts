import type { Prisma } from "../../../generated/prisma/client.ts";
import type { ExpenseFilter } from "../schemas/filter-expenses.schema.ts";

const expenseSelection = {
  id: true, categoryId: true, amount: true, description: true, reference: true,
  status: true, incurredAt: true, postedAt: true, correctedFromId: true,
} satisfies Prisma.ExpenseSelect;

export async function listExpenses(tx: Prisma.TransactionClient, { categoryId, status, from, to, page, limit }: ExpenseFilter) {
  const where = {
    categoryId, status, incurredAt: { gte: from ? new Date(from) : undefined, lte: to ? new Date(to) : undefined },
  };
  const [items, total] = await Promise.all([
    tx.expense.findMany({ where, select: expenseSelection,
      orderBy: [{ incurredAt: "desc" }, { id: "asc" }], skip: (page - 1) * limit, take: limit }),
    tx.expense.count({ where }),
  ]);
  return { items, total, page, limit };
}

export function findExpense(tx: Prisma.TransactionClient, id: string) {
  return tx.expense.findUnique({ where: { id }, select: { ...expenseSelection, correction: { select: { id: true, status: true } } } });
}

export async function lockExpense(tx: Prisma.TransactionClient, id: string) {
  const [row] = await tx.$queryRaw<{ id: string; status: string; categoryId: string; amount: bigint }[]>`
    SELECT id, status, amount, category_id AS "categoryId" FROM expenses WHERE id = ${id}::uuid FOR UPDATE
  `;
  return row;
}

export function insertExpense(tx: Prisma.TransactionClient, data: Prisma.ExpenseUncheckedCreateInput) {
  return tx.expense.create({ data, select: { id: true, status: true } });
}

export function editExpense(tx: Prisma.TransactionClient, id: string, data: Prisma.ExpenseUncheckedUpdateInput) {
  return tx.expense.update({ where: { id }, data, select: { id: true, status: true } });
}
