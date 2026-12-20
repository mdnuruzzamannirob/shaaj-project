import type { Prisma, PrismaClient } from "../../generated/prisma/client.ts";

export const selection = {
  id: true, createdAt: true, actorId: true, action: true, target: true, reason: true,
  actor: { select: { displayName: true } },
} as const;

export async function listAuditRecords(prisma: PrismaClient, where: Prisma.AuditWhereInput, page: number, limit: number) {
  return prisma.$transaction([
    prisma.audit.count({ where }),
    prisma.audit.findMany({
      where, select: selection, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (page - 1) * limit, take: limit,
    }),
  ]);
}

export async function findAuditRecord(prisma: PrismaClient, id: string) {
  return prisma.audit.findUnique({ where: { id: id }, select: selection });
}
