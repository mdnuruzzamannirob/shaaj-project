import type { Prisma } from "../../../generated/prisma/client.ts";
import type { ExpenseCategoryFilter } from "../schemas/filter-expenses.schema.ts";

export async function listExpenseCategories(tx: Prisma.TransactionClient, { q, active, page, limit }: ExpenseCategoryFilter) {
  const where = { active, name: q ? { contains: q, mode: "insensitive" as const } : undefined };
  const [items, total] = await Promise.all([
    tx.expenseCategory.findMany({ where, select: { id: true, name: true, active: true },
      orderBy: [{ normalizedName: "asc" }, { id: "asc" }], skip: (page - 1) * limit, take: limit }),
    tx.expenseCategory.count({ where }),
  ]);
  return { items, total, page, limit };
}

export function findActiveExpenseCategory(tx: Prisma.TransactionClient, id: string) {
  return tx.$queryRaw<{ id: string }[]>`SELECT id FROM expense_categories WHERE id = ${id}::uuid AND active FOR SHARE`;
}

export function insertExpenseCategory(tx: Prisma.TransactionClient, data: { name: string; normalizedName: string }) {
  return tx.expenseCategory.create({ data, select: { id: true } });
}

export function editExpenseCategory(tx: Prisma.TransactionClient, id: string, data: {
  name?: string; normalizedName?: string; active?: boolean;
}) {
  return tx.expenseCategory.update({ where: { id }, data, select: { id: true } });
}
