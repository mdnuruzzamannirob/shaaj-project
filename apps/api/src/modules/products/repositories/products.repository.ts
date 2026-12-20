import type { PrismaClient } from "../../../generated/prisma/client.ts";
import { publicProduct } from "../services/publication.service.ts";

export async function findAdminProductRecord(prisma: PrismaClient, id: string) {
  return prisma.product.findUnique({
    where: { id: id },
    select: {
      id: true, slug: true, names: true, descriptions: true, details: true,
      status: true, featured: true, sizeGuideId: true, publishedAt: true,
      categories: { select: { categoryId: true } },
      media: { select: { mediaId: true }, orderBy: { position: "asc" } },
    },
  });
}

export async function findPublicProductRecord(prisma: PrismaClient, slug: string, at: Date) {
  return prisma.product.findFirst({
    where: { slug: slug, ...publicProduct(at) },
    select: {
      id: true, slug: true, names: true, descriptions: true, details: true,
      sizeGuide: { select: { name: true, unit: true, rows: true } },
      media: { orderBy: { position: "asc" }, select: { media: { select: { objectKey: true } } } },
      categories: { select: { categoryId: true } },
      collections: {
        where: { collection: { startsAt: { lte: at }, OR: [{ endsAt: null }, { endsAt: { gt: at } }] } },
        select: { collectionId: true },
      },
      variants: {
        where: { active: true, price: { isNot: null } },
        orderBy: { sku: "asc" },
        select: {
          id: true, sku: true, options: true,
          price: { select: { regular: true, sale: true, startsAt: true, endsAt: true } },
        },
      },
    },
  });
}

export async function findRelatedProducts(prisma: PrismaClient, product: { id: string; categories: { categoryId: string }[]; collections: { collectionId: string }[] }, at: Date) {
  return prisma.product.findMany({
    where: {
      ...publicProduct(at),
      id: { not: product.id },
      OR: [
        { categories: { some: { categoryId: { in: product.categories.map(({ categoryId }) => categoryId) } } } },
        { collections: { some: { collectionId: { in: product.collections.map(({ collectionId }) => collectionId) } } } },
      ],
    },
    orderBy: [{ featured: "desc" }, { publishedAt: "desc" }, { slug: "asc" }],
    take: 8,
    select: { id: true, slug: true, names: true },
  });
}
