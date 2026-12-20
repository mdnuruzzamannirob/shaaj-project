import type { z } from "zod";
import type { Prisma } from "../../generated/prisma/client.ts";
import { CatalogWriteError } from "../catalog/catalog-write-error.ts";
import { findCategoryAncestors } from "./categories.repository.ts";
import type { categoryInput } from "./schemas/create-category.schema.ts";

export async function writeCategory(transaction: Prisma.TransactionClient, data: z.infer<typeof categoryInput>, id?: string) {
  if (data.parentId) {
    const parents = await findCategoryAncestors(transaction, data.parentId);
    if (!parents.length) throw new CatalogWriteError(400);
    if (parents.some((parent) => parent.id === id)) throw new CatalogWriteError(409);
  }
  return id
    ? transaction.category.update({ where: { id }, data, select: { id: true } })
    : transaction.category.create({ data, select: { id: true } });
}
