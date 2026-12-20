import type { Prisma, PrismaClient } from "../../generated/prisma/client.ts";

export const selection = {
  id: true,
  name: true,
  permissions: { select: { permission: { select: { code: true } } } },
} as const;

export async function listRoleRecords(prisma: PrismaClient, where: Prisma.RoleWhereInput, page: number, limit: number) {
  return prisma.$transaction([
    prisma.role.count({ where }),
    prisma.role.findMany({
      where,
      select: selection,
      orderBy: [{ name: "asc" }, { id: "asc" }],
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);
}

export async function findRoleRecord(prisma: PrismaClient, id: string) {
  return prisma.role.findUnique({ where: { id: id }, select: selection });
}
