import type { Prisma, PrismaClient } from "../../generated/prisma/client.ts";

export const selection = {
  id: true, mediaId: true, target: true, position: true, startsAt: true, endsAt: true,
  media: { select: { objectKey: true, altText: true } },
} as const;

export async function listBannerRecords(prisma: PrismaClient, where: Prisma.BannerWhereInput, page: number, limit: number) {
  return prisma.$transaction([
    prisma.banner.count({ where }),
    prisma.banner.findMany({
      where, select: selection, orderBy: [{ position: "asc" }, { id: "asc" }], skip: (page - 1) * limit, take: limit,
    }),
  ]);
}

export async function findBannerRecord(prisma: PrismaClient, id: string) {
  return prisma.banner.findUnique({ where: { id: id }, select: selection });
}
