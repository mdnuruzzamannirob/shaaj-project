import type { z } from "zod";
import type { PrismaClient } from "../../../generated/prisma/client.ts";
import { writeProcurement } from "../../procurement/procurement-write.ts";
import { editExpenseCategory, insertExpenseCategory } from "../repositories/expense-categories.repository.ts";
import type { createExpenseCategory, updateExpenseCategory } from "../schemas/create-expense-category.schema.ts";

type Actor = { userId: string; sessionId: string };
const normalize = (name: string) => name.normalize("NFKC").trim().replace(/\s+/gu, " ").toLowerCase();

export function createCategory(prisma: PrismaClient, actor: Actor, key: string, data: z.infer<typeof createExpenseCategory>) {
  return writeProcurement(prisma, actor, key, {
    collection: "expense-categories", operation: "create", action: "expense-category.create", permission: "expenses.category", data,
  }, (tx) => insertExpenseCategory(tx, { ...data, normalizedName: normalize(data.name) }));
}

export function updateCategory(prisma: PrismaClient, actor: Actor, id: string, key: string, data: z.infer<typeof updateExpenseCategory>) {
  return writeProcurement(prisma, actor, key, {
    collection: "expense-categories", operation: "update", action: "expense-category.update", permission: "expenses.category", id, data,
  }, (tx) => editExpenseCategory(tx, id, { ...data, normalizedName: data.name ? normalize(data.name) : undefined }));
}
