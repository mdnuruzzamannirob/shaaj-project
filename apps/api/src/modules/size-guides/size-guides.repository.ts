import type { Prisma, PrismaClient } from "../../generated/prisma/client.ts";

export const selection = { id: true, name: true, unit: true, rows: true } as const;

export async function listSizeGuideRecords(prisma: PrismaClient, where: Prisma.SizeGuideWhereInput, page: number, limit: number) {
  return prisma.$transaction([
    prisma.sizeGuide.count({ where }),
    prisma.sizeGuide.findMany({
      where, select: selection, orderBy: [{ name: "asc" }, { id: "asc" }], skip: (page - 1) * limit, take: limit,
    }),
  ]);
}

export async function findSizeGuideRecord(prisma: PrismaClient, id: string) {
  return prisma.sizeGuide.findUnique({ where: { id: id }, select: selection });
}
