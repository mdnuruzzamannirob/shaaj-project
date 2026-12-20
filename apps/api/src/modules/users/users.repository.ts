import type { Prisma, PrismaClient } from "../../generated/prisma/client.ts";

export const selection = {
  id: true,
  email: true,
  displayName: true,
  status: true,
  roles: { select: { roleId: true } },
} as const;

export async function listStaffRecords(prisma: PrismaClient, where: Prisma.UserWhereInput, page: number, limit: number) {
  return prisma.$transaction([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      select: selection,
      orderBy: [{ email: "asc" }, { id: "asc" }],
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);
}

export async function findStaffRecord(prisma: PrismaClient, id: string) {
  return prisma.user.findUnique({ where: { id: id, kind: "STAFF" }, select: selection });
}
