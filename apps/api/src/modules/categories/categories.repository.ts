import type { Prisma, PrismaClient } from "../../generated/prisma/client.ts";

export async function listCategoryRecords(prisma: PrismaClient, where: Prisma.CategoryWhereInput, page: number, limit: number) {
  return prisma.$transaction([
    prisma.category.count({ where }),
    prisma.category.findMany({
      where, select: { id: true, slug: true, names: true, parentId: true, featured: true },
      orderBy: { slug: "asc" }, skip: (page - 1) * limit, take: limit,
    }),
  ]);
}

export async function findCategoryRecord(prisma: PrismaClient, id: string) {
  return prisma.category.findUnique({
    where: { id: id }, select: { id: true, slug: true, names: true, parentId: true, featured: true },
  });
}

export function findCategoryAncestors(tx: Prisma.TransactionClient, parentId: string) {
  return tx.$queryRaw<{ id: string }[]>`
      WITH RECURSIVE parents AS (
        SELECT id, parent_id FROM categories WHERE id = ${parentId}::uuid
        UNION
        SELECT categories.id, categories.parent_id FROM categories JOIN parents ON categories.id = parents.parent_id
      )
      SELECT id FROM parents
    `;
}
