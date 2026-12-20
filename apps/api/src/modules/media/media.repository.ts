import type { Prisma, PrismaClient } from "../../generated/prisma/client.ts";

export const selection = { id: true, objectKey: true, altText: true, variants: true } as const;

export async function listMediaRecords(prisma: PrismaClient, where: Prisma.MediaWhereInput, page: number, limit: number) {
  return prisma.$transaction([
    prisma.media.count({ where }),
    prisma.media.findMany({
      where, select: selection, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (page - 1) * limit, take: limit,
    }),
  ]);
}

export async function findMediaRecord(prisma: PrismaClient, id: string) {
  return prisma.media.findUnique({ where: { id: id }, select: selection });
}
