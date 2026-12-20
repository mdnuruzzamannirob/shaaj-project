import type { Prisma, PrismaClient } from "../../generated/prisma/client.ts";

export async function listLocationRecords(prisma: PrismaClient, where: Prisma.LocationWhereInput, page: number, limit: number) {
  return prisma.$transaction([
    prisma.location.count({ where }),
    prisma.location.findMany({
      where,
      select: { id: true, name: true, code: true, level: true, parentId: true, active: true },
      orderBy: [{ name: "asc" }, { code: "asc" }],
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);
}
