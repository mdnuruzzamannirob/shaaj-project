import type { Prisma, PrismaClient } from "../../generated/prisma/client.ts";

export const selection = { id: true, key: true, value: true, public: true } as const;

export async function listSettingRecords(prisma: PrismaClient, where: Prisma.SettingWhereInput, page: number, limit: number) {
  return prisma.$transaction([
    prisma.setting.count({ where }),
    prisma.setting.findMany({
      where,
      select: selection,
      orderBy: { key: "asc" },
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);
}

export async function findSettingRecord(prisma: PrismaClient, id: string) {
  return prisma.setting.findUnique({
    where: { id: id },
    select: selection,
  });
}
