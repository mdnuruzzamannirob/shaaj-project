import { writeCoupon } from "../coupons/coupons.service.ts";
import { couponInput } from "../coupons/schemas/coupon.schema.ts";
import { writeLookbook } from "../lookbooks/lookbooks.service.ts";
import { lookbookInput } from "../lookbooks/schemas/lookbook.schema.ts";
import { writeBanner } from "../banners/banners.service.ts";
import { bannerInput } from "../banners/schemas/banner.schema.ts";
import { updatePriceBatch, writePrice } from "../pricing/pricing.service.ts";
import { priceBatchInput } from "../pricing/schemas/bulk-update-prices.schema.ts";
import { priceInput } from "../pricing/schemas/update-price.schema.ts";
import { createHash } from "node:crypto";
import type { z } from "zod";
import { Prisma, type PrismaClient } from "../../generated/prisma/client.ts";
import { attributeInput } from "../attributes/schemas/create-attribute.schema.ts";
import { variantInput } from "../variants/schemas/create-variant.schema.ts";
import { writeAttribute, writeVariant } from "../variants/variants.service.ts";
import { CatalogWriteError } from "./catalog-write-error.ts";
import { recordStaffMutation } from "../audit/audit.service.ts";
import { writeCollection } from "../collections/collections.service.ts";
import { collectionInput } from "../collections/schemas/create-collection.schema.ts";
import { categoryInput } from "../categories/schemas/create-category.schema.ts";
import { sizeGuideInput } from "../size-guides/schemas/create-size-guide.schema.ts";
import { bulkProductInput } from "./schemas/bulk-update-products.schema.ts";
import { productEditInput } from "./schemas/update-product.schema.ts";
import { requirePublicationReady } from "./services/publication.service.ts";

export type CatalogInput =
  | { entity: "category"; data: z.infer<typeof categoryInput> }
  | { entity: "product"; data: z.infer<typeof productEditInput> }
  | { entity: "size-guide"; data: z.infer<typeof sizeGuideInput> }
  | { entity: "attribute"; data: z.infer<typeof attributeInput> }
  | { entity: "variant"; data: z.infer<typeof variantInput> }
  | { entity: "collection"; data: z.infer<typeof collectionInput> }
  | { entity: "price"; data: z.infer<typeof priceInput> }
  | { entity: "price-batch"; data: z.infer<typeof priceBatchInput> }
  | { entity: "product-batch"; data: z.infer<typeof bulkProductInput> }
  | { entity: "banner"; data: z.infer<typeof bannerInput> }
  | { entity: "lookbook"; data: z.infer<typeof lookbookInput> }
  | { entity: "coupon"; data: z.infer<typeof couponInput> };

export { CatalogWriteError };

async function writeCategory(transaction: Prisma.TransactionClient, data: z.infer<typeof categoryInput>, id?: string) {
  if (data.parentId) {
    const parents = await transaction.$queryRaw<{ id: string }[]>`
      WITH RECURSIVE parents AS (
        SELECT id, parent_id FROM categories WHERE id = ${data.parentId}::uuid
        UNION
        SELECT categories.id, categories.parent_id FROM categories JOIN parents ON categories.id = parents.parent_id
      )
      SELECT id FROM parents
    `;
    if (!parents.length) throw new CatalogWriteError(400);
    if (parents.some((parent) => parent.id === id)) throw new CatalogWriteError(409);
  }
  return id
    ? transaction.category.update({ where: { id }, data, select: { id: true } })
    : transaction.category.create({ data, select: { id: true } });
}

async function writeProduct(transaction: Prisma.TransactionClient, input: z.infer<typeof productEditInput>, id?: string) {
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

export async function writeCatalog(
  prisma: PrismaClient,
  actor: { userId: string; sessionId: string },
  key: string,
  input: CatalogInput,
  id?: string,
) {
  const collection = {
    product: "products", category: "categories", "size-guide": "size-guides",
    attribute: "attributes", variant: "variants", collection: "collections", price: "pricing", "price-batch": "pricing", "product-batch": "products", banner: "banners", lookbook: "lookbooks", coupon: "coupons",
  }[input.entity];
  const batch = input.entity === "price-batch" || input.entity === "product-batch";
  const operation = id || batch ? "update" : "create";
  const permission = `${collection}.${operation}`;
  const scope = `${actor.userId}:${collection}:${batch ? "batch" : id ?? "create"}`;
  const requestHash = createHash("sha256").update(JSON.stringify(input)).digest("hex");

  try {
    return await prisma.$transaction(async (transaction) => {
      // Serialize tree reparenting with membership changes and catalog writes.
      await transaction.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(102717, 22)`;
      const session = await transaction.session.findFirst({
        where: {
          id: actor.sessionId, userId: actor.userId, revokedAt: null, expiresAt: { gt: new Date() },
          user: {
            kind: "STAFF",
            status: "ACTIVE",
            roles: { some: { role: { permissions: { some: { permission: { code: permission } } } } } },
          },
        },
        select: { id: true },
      });
      if (!session) throw new CatalogWriteError(403);

      const where = { scope_key: { scope, key } };
      const prior = await transaction.idempotency.findUnique({ where });
      if (prior && prior.expiresAt > new Date()) {
        if (prior.requestHash !== requestHash) throw new CatalogWriteError(409);
        return prior.result;
      }
      if (prior) await transaction.idempotency.delete({ where });

      let result: { id: string } | { changed: number };
      switch (input.entity) {
        case "category":
          result = await writeCategory(transaction, input.data, id);
          break;
        case "product":
          result = await writeProduct(transaction, input.data, id);
          break;
        case "size-guide":
          result = id
            ? await transaction.sizeGuide.update({ where: { id }, data: input.data, select: { id: true } })
            : await transaction.sizeGuide.create({ data: input.data, select: { id: true } });
          break;
        case "attribute":
          result = await writeAttribute(transaction, input.data, id);
          break;
        case "variant":
          result = await writeVariant(transaction, input.data, id);
          break;
        case "collection":
          result = await writeCollection(transaction, input.data, id);
          break;
        case "banner":
          result = await writeBanner(transaction, input.data, id);
          break;
        case "lookbook":
          result = await writeLookbook(transaction, input.data, id);
          break;
        case "coupon":
          result = await writeCoupon(transaction, input.data, id);
          break;
        case "price":
          result = await writePrice(transaction, input.data, id);
          break;
        case "price-batch": {
          const changed = await updatePriceBatch(transaction, input.data);
          for (const entry of changed) {
            await recordStaffMutation(transaction, actor.userId, "price.update", `pricing/${entry.id}`);
          }
          result = { changed: changed.length };
          break;
        }
        case "product-batch": {
          const { ids, featured } = input.data;
          const count = await transaction.product.count({ where: { id: { in: ids } } });
          if (count !== ids.length) throw new CatalogWriteError(400);

          const changed = await transaction.product.updateManyAndReturn({
            where: { id: { in: ids }, featured: { not: featured } },
            data: { featured },
            select: { id: true },
          });
          for (const product of changed) {
            await recordStaffMutation(transaction, actor.userId, "product.update", `products/${product.id}`);
          }
          result = { changed: changed.length };
          break;
        }
      }

      if (input.entity !== "price-batch" && input.entity !== "product-batch" && "id" in result) {
        await recordStaffMutation(transaction, actor.userId, `${input.entity}.${operation}`, `${collection}/${result.id}`);
      }
      await transaction.idempotency.create({
        data: { scope, key, requestHash, result, expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000) },
      });
      return result;
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2002") throw new CatalogWriteError(409);
      if (error.code === "P2025") throw new CatalogWriteError(404);
    }
    throw error;
  }
}
