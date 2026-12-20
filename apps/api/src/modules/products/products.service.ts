import type { z } from "zod";
import type { Prisma } from "../../generated/prisma/client.ts";
import { CatalogWriteError } from "../catalog/catalog-write-error.ts";
import type { bulkProductInput } from "./schemas/bulk-update-products.schema.ts";
import type { productEditInput } from "./schemas/update-product.schema.ts";
import { requirePublicationReady } from "./services/publication.service.ts";

export async function writeProduct(transaction: Prisma.TransactionClient, input: z.infer<typeof productEditInput>, id?: string) {
  const { categoryIds, mediaIds, status, ...data } = input;
  const categoryCount = await transaction.category.count({ where: { id: { in: categoryIds } } });
  if (categoryCount !== categoryIds.length) throw new CatalogWriteError(400);
  if (data.sizeGuideId && !await transaction.sizeGuide.findUnique({ where: { id: data.sizeGuideId }, select: { id: true } })) {
    throw new CatalogWriteError(400);
  }
  if (mediaIds && await transaction.media.count({ where: { id: { in: mediaIds } } }) !== mediaIds.length) {
    throw new CatalogWriteError(400);
  }

  const previous = id ? await transaction.product.findUnique({
    where: { id }, select: { status: true, publishedAt: true },
  }) : null;
  if (id && !previous) throw new CatalogWriteError(404);
  if (previous?.status === "archived") throw new CatalogWriteError(409);

  const nextStatus = id ? status ?? previous?.status ?? "draft" : "draft";
  if (id) await transaction.productCategory.deleteMany({ where: { productId: id, categoryId: { notIn: categoryIds } } });

  const result = id
    ? await transaction.product.update({ where: { id }, data, select: { id: true } })
    : await transaction.product.create({ data, select: { id: true } });

  await transaction.productCategory.createMany({
    data: categoryIds.map((categoryId) => ({ categoryId, productId: result.id })),
    skipDuplicates: true,
  });
  if (mediaIds) {
    await transaction.productMedia.deleteMany({ where: { productId: result.id } });
    await transaction.productMedia.createMany({
      data: mediaIds.map((mediaId, index) => ({ productId: result.id, mediaId, position: index + 1 })),
    });
  }

  if (nextStatus === "published") await requirePublicationReady(transaction, result.id);
  if (id && nextStatus !== previous?.status) {
    await transaction.product.update({
      where: { id },
      data: {
        status: nextStatus,
        publishedAt: nextStatus === "published" ? new Date()
          : nextStatus === "archived" ? previous?.publishedAt : null,
      },
    });
  }
  return result;
}

export async function setFeaturedProducts(transaction: Prisma.TransactionClient, input: z.infer<typeof bulkProductInput>) {
  const { ids, featured } = input;
  const count = await transaction.product.count({ where: { id: { in: ids } } });
  if (count !== ids.length) throw new CatalogWriteError(400);

  return transaction.product.updateManyAndReturn({
    where: { id: { in: ids }, featured: { not: featured } },
    data: { featured },
    select: { id: true },
  });
}
