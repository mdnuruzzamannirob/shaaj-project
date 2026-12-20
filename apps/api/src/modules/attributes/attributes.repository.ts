import type { Prisma, PrismaClient } from "../../generated/prisma/client.ts";

export const attributeSelect = { id: true, name: true, choices: true } as const;

export function listAttributes(prisma: PrismaClient, filter: Prisma.StringFilter, pagination: { skip: number; take: number }) {
  const where = { name: filter };
  return prisma.$transaction([
    prisma.attribute.count({ where }),
    prisma.attribute.findMany({ where, orderBy: { name: "asc" }, select: attributeSelect, ...pagination }),
  ]);
}

export function findAttribute(prisma: PrismaClient, where: { id: string }) {
  return prisma.attribute.findUnique({ where, select: attributeSelect });
}
