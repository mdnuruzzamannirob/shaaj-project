import type { Prisma, PrismaClient } from "../../generated/prisma/client.ts";

export const selection = { id: true, variantId: true, regular: true, sale: true, startsAt: true, endsAt: true } as const;

export async function listPriceRecords(prisma: PrismaClient, where: Prisma.PriceWhereInput, page: number, limit: number) {
  return prisma.$transaction([
    prisma.price.count({ where }),
    prisma.price.findMany({
      where, select: selection, orderBy: { id: "asc" }, skip: (page - 1) * limit, take: limit,
    }),
  ]);
}

export async function findPriceRecord(prisma: PrismaClient, id: string) {
  return prisma.price.findUnique({ where: { id: id }, select: selection });
}
