import type { Prisma, PrismaClient } from "../../generated/prisma/client.ts";

export const selection = { id: true, code: true, description: true } as const;

export async function listPermissionRecords(prisma: PrismaClient, where: Prisma.PermissionWhereInput, page: number, limit: number) {
  return prisma.$transaction([
    prisma.permission.count({ where }),
    prisma.permission.findMany({
      where,
      select: selection,
      orderBy: [{ code: "asc" }, { id: "asc" }],
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);
}

export async function findPermissionRecord(prisma: PrismaClient, id: string) {
  return prisma.permission.findUnique({ where: { id: id }, select: selection });
}
