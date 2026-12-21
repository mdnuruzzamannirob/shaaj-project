import type { RequestHandler } from "express";
import { z } from "zod";
import type { PrismaClient } from "../../../generated/prisma/client.ts";
import type { ImageStorage } from "../../../infrastructure/storage/interfaces/storage-provider.interface.ts";
import { catalogSlug } from "../../categories/schemas/create-category.schema.ts";
import { effectivePrice } from "../../pricing/price-calculator.service.ts";
import { averageApprovedRating } from "../../reviews/reviews.repository.ts";
import { localizedProductText } from "../localized-product-text.ts";
import { findPublicProductRecord, findRelatedProducts } from "../repositories/products.repository.ts";

export function createProductsController(prisma: PrismaClient, mediaStorage?: ImageStorage) {
  const getProduct: RequestHandler = async (request, response) => {
    const slug = catalogSlug.safeParse(request.params.slug);
    if (!slug.success) {
      response.status(400).json({ error: { code: "INVALID_INPUT", message: "Check request fields" } });
      return;
    }
    const at = new Date();
    const locale = request.acceptsLanguages("en", "bn") === "bn" ? "bn" : "en";
    response.vary("Accept-Language");

    const product = await findPublicProductRecord(prisma, slug.data, at);
    if (!product) {
      response.status(404).json({ error: { code: "NOT_FOUND", message: "Record unavailable" } });
      return;
    }

    const [candidates, averageRating] = await Promise.all([
      findRelatedProducts(prisma, product, at),
      averageApprovedRating(prisma, product.id, at),
    ]);

    const variants = product.variants.flatMap(({ price, ...variant }) => price
      ? [{ ...variant, price: Number(effectivePrice(price, at)), available: null }]
      : []);
    const options = variants.map(({ options }) => z.object({ size: z.string(), color: z.string() }).parse(options));
    response.json({
      id: product.id,
      slug: product.slug,
      names: product.names,
      name: localizedProductText(product.names, locale),
      description: localizedProductText(product.descriptions, locale),
      details: product.details,
      options: {
        size: [...new Set(options.map(({ size }) => size))],
        color: [...new Set(options.map(({ color }) => color))],
      },
      variants,
      images: mediaStorage ? product.media.map(({ media }) => mediaStorage.publicUrl(media.objectKey)) : [],
      guide: product.sizeGuide,
      related: candidates.map((candidate) => ({ ...candidate, name: localizedProductText(candidate.names, locale) })),
      price: variants.length ? Math.min(...variants.map(({ price }) => price)) : null,
      averageRating,
    });
  };

  return { getProduct };
}
