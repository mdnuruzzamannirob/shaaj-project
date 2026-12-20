import type { Prisma, PrismaClient } from "../../generated/prisma/client.ts";
import { publicProduct } from "../products/services/publication.service.ts";

export function lookbookQuery(now: Date, staff: boolean) {
  const visibleItem = staff ? {} : { product: publicProduct(now) };
  return {
    where: staff ? {} : { publishedAt: { lte: now }, lookItems: { some: visibleItem } },
    select: {
      id: true, slug: true, titles: true, publishedAt: true,
      lookItems: {
        where: visibleItem,
        orderBy: { position: "asc" },
        select: {
          mediaId: true, productId: true, position: true,
          media: { select: { objectKey: true, altText: true } },
          product: { select: { slug: true } },
        },
      },
    },
  } satisfies { where: Prisma.LookbookWhereInput; select: Prisma.LookbookSelect };
}

export async function listLookbookRecords(prisma: PrismaClient, where: Prisma.LookbookWhereInput, base: ReturnType<typeof lookbookQuery>, page: number, limit: number) {
  return prisma.$transaction([
    prisma.lookbook.count({ where }),
    prisma.lookbook.findMany({
      where, select: base.select, orderBy: [{ publishedAt: { sort: "desc", nulls: "last" } }, { slug: "asc" }],
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);
}

export async function findLookbookRecord(prisma: PrismaClient, where: Prisma.LookbookWhereInput, base: ReturnType<typeof lookbookQuery>) {
  return prisma.lookbook.findFirst({ where: { ...base.where, ...where }, select: base.select });
}
