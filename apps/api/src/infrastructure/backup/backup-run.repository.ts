import type { Prisma, PrismaClient } from "../../generated/prisma/client.ts";

export function listBackupRunRecords(prisma: PrismaClient, where: Prisma.BackupRunWhereInput, page: number, limit: number) {
  return prisma.$transaction([
    prisma.backupRun.count({ where }),
    prisma.backupRun.findMany({
      where,
      select: { id: true, kind: true, status: true, completedAt: true },
      orderBy: [{ startedAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);
}
