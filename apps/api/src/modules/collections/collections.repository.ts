import type { Prisma, PrismaClient } from "../../generated/prisma/client.ts";
import { publishedBy } from "./collections.service.ts";

export const collectionSelection = {
  id: true, slug: true, names: true, featured: true, startsAt: true, endsAt: true,
} as const;
export const orderedItems = { select: { productId: true, position: true }, orderBy: { position: "asc" } } as const;

export const selection = { ...collectionSelection, items: orderedItems };

export async function listAdminCollectionRecords(prisma: PrismaClient, where: Prisma.CollectionWhereInput, page: number, limit: number) {
  return prisma.$transaction([
    prisma.collection.count({ where }),
    prisma.collection.findMany({
      where, select: selection, orderBy: { slug: "asc" }, skip: (page - 1) * limit, take: limit,
    }),
  ]);
}

export async function findAdminCollectionRecord(prisma: PrismaClient, id: string) {
  return prisma.collection.findUnique({ where: { id: id }, select: selection });
}

export async function listPublicCollectionRecords(prisma: PrismaClient, where: Prisma.CollectionWhereInput, now: Date, page: number, limit: number) {
  return prisma.$transaction([
    prisma.collection.count({ where }),
    prisma.collection.findMany({
      where,
      select: { ...collectionSelection, items: { ...orderedItems, where: { product: publishedBy(now) } } },
      orderBy: [{ featured: "desc" }, { startsAt: "desc" }, { slug: "asc" }],
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);
}

export async function findPublicCollectionRecord(prisma: PrismaClient, slug: string, where: Prisma.CollectionWhereInput, now: Date) {
  return prisma.collection.findFirst({
    where: { slug: slug, ...where },
    select: { ...collectionSelection, items: { ...orderedItems, where: { product: publishedBy(now) } } },
  });
}
