import express from "express";
import { z } from "zod";
import type { Prisma, PrismaClient } from "../../generated/prisma/client.ts";
import type { ImageStorage } from "../../infrastructure/storage/interfaces/storage-provider.interface.ts";
import { catalogSlug } from "../categories/schemas/create-category.schema.ts";
import { publishedBy } from "../collections/collections.service.ts";
import { effectivePrice } from "../pricing/price-calculator.service.ts";

const localized = z.object({ en: z.string().optional(), bn: z.string().optional() });
type Locale = "en" | "bn";

function text(value: unknown, locale: Locale): string {
  const result = localized.safeParse(value);
  return result.data?.[locale] || result.data?.en || result.data?.bn || "";
}

function publicProduct(at: Date): Prisma.ProductWhereInput {
  return {
    ...publishedBy(at),
    media: { some: {} },
    variants: { some: { active: true, price: { isNot: null } } },
  };
}

export function createProductsRouter(prisma: PrismaClient, mediaStorage?: ImageStorage): express.Router {
  const router = express.Router();

  router.get("/:slug", async (request, response) => {
    const slug = catalogSlug.safeParse(request.params.slug);
    if (!slug.success) {
      response.status(400).json({ error: { code: "INVALID_INPUT", message: "Check request fields" } });
      return;
    }
    const at = new Date();
    const locale: Locale = request.acceptsLanguages("en", "bn") === "bn" ? "bn" : "en";
    response.vary("Accept-Language");

    const product = await prisma.product.findFirst({
      where: { slug: slug.data, ...publicProduct(at) },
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
    if (!product) {
      response.status(404).json({ error: { code: "NOT_FOUND", message: "Record unavailable" } });
      return;
    }

    const candidates = await prisma.product.findMany({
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

    const variants = product.variants.flatMap(({ price, ...variant }) => price
      ? [{ ...variant, price: Number(effectivePrice(price, at)), available: null }]
      : []);
    const options = variants.map(({ options }) => z.object({ size: z.string(), color: z.string() }).parse(options));
    response.json({
      id: product.id,
      slug: product.slug,
      names: product.names,
      name: text(product.names, locale),
      description: text(product.descriptions, locale),
      details: product.details,
      options: {
        size: [...new Set(options.map(({ size }) => size))],
        color: [...new Set(options.map(({ color }) => color))],
      },
      variants,
      images: mediaStorage ? product.media.map(({ media }) => mediaStorage.publicUrl(media.objectKey)) : [],
      guide: product.sizeGuide,
      related: candidates.map((candidate) => ({ ...candidate, name: text(candidate.names, locale) })),
      price: variants.length ? Math.min(...variants.map(({ price }) => price)) : null,
      averageRating: null,
    });
  });
  return router;
}
