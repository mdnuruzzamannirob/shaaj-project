import type { Prisma, PrismaClient } from "../../generated/prisma/client.ts";

export const variantSelect = { id: true, productId: true, sku: true, options: true, active: true } as const;

export function listVariants(prisma: PrismaClient, filter: Prisma.StringFilter, pagination: { skip: number; take: number }) {
  const where = { sku: filter };
  return prisma.$transaction([
    prisma.variant.count({ where }),
    prisma.variant.findMany({ where, orderBy: { sku: "asc" }, select: variantSelect, ...pagination }),
  ]);
}

export function findVariant(prisma: PrismaClient, where: { id: string }) {
  return prisma.variant.findUnique({ where, select: variantSelect });
}
