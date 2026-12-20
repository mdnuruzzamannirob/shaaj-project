import { createHash } from "node:crypto";
import type { z } from "zod";
import { Prisma, type PrismaClient } from "../../generated/prisma/client.ts";
import { writeAttribute } from "../attributes/attributes.service.ts";
import { attributeInput } from "../attributes/schemas/create-attribute.schema.ts";
import { recordStaffMutation } from "../audit/audit.service.ts";
import { writeBanner } from "../banners/banners.service.ts";
import { bannerInput } from "../banners/schemas/banner.schema.ts";
import { writeCategory } from "../categories/categories.service.ts";
import { categoryInput } from "../categories/schemas/create-category.schema.ts";
import { writeCollection } from "../collections/collections.service.ts";
import { collectionInput } from "../collections/schemas/create-collection.schema.ts";
import { writeCoupon } from "../coupons/coupons.service.ts";
import { couponInput } from "../coupons/schemas/coupon.schema.ts";
import { writeLookbook } from "../lookbooks/lookbooks.service.ts";
import { lookbookInput } from "../lookbooks/schemas/lookbook.schema.ts";
import { updatePriceBatch, writePrice } from "../pricing/pricing.service.ts";
import { priceBatchInput } from "../pricing/schemas/bulk-update-prices.schema.ts";
import { priceInput } from "../pricing/schemas/update-price.schema.ts";
import { setFeaturedProducts, writeProduct } from "../products/products.service.ts";
import { bulkProductInput } from "../products/schemas/bulk-update-products.schema.ts";
import { productEditInput } from "../products/schemas/update-product.schema.ts";
import { sizeGuideInput } from "../size-guides/schemas/create-size-guide.schema.ts";
import { writeSizeGuide } from "../size-guides/size-guides.service.ts";
import { variantInput } from "../variants/schemas/create-variant.schema.ts";
import { writeVariant } from "../variants/variants.service.ts";
import { CatalogWriteError } from "./catalog-write-error.ts";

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
          result = await writeSizeGuide(transaction, input.data, id);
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
          const changed = await setFeaturedProducts(transaction, input.data);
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
