import type { RequestHandler } from "express";
import { z } from "zod";
import { searchablePagination } from "../../common/schemas/pagination.schema.ts";
import type { Prisma, PrismaClient } from "../../generated/prisma/client.ts";
import type { ImageStorage } from "../../infrastructure/storage/interfaces/storage-provider.interface.ts";
import { catalogSlug } from "../categories/schemas/create-category.schema.ts";
import { findLookbookRecord, listLookbookRecords, lookbookQuery } from "./lookbooks.repository.ts";

const errors = {
  400: { error: { code: "INVALID_INPUT", message: "Check request fields" } },
  403: { error: { code: "ACCESS_DENIED", message: "Access denied" } },
  404: { error: { code: "NOT_FOUND", message: "Record unavailable" } },
  409: { error: { code: "CONFLICT", message: "Refresh before retrying" } },
};

function present(
  item: Prisma.LookbookGetPayload<{ select: ReturnType<typeof lookbookQuery>["select"] }>,
  storage?: ImageStorage,
) {
  return {
    id: item.id, slug: item.slug, names: item.titles, status: item.publishedAt ? "published" : "pending",
    lookItems: item.lookItems.map(({ media, product, ...entry }) => ({
      ...entry, productSlug: product.slug, imageUrl: storage?.publicUrl(media.objectKey) ?? null, altText: media.altText,
    })),
  };
}

export function createLookbooksController(prisma: PrismaClient, storage?: ImageStorage, staff = false) {

  const listLookbooks: RequestHandler = async (request, response) => {
    const query = (staff ? searchablePagination : searchablePagination.omit({ q: true })).safeParse(request.query);
    if (!query.success) {
      response.status(400).json(errors[400]);
      return;
    }

    const { page, limit } = query.data;
    const base = lookbookQuery(new Date(), staff);
    const where: Prisma.LookbookWhereInput = {
      ...base.where,
      slug: "q" in query.data ? { contains: String(query.data.q), mode: "insensitive" } : undefined,
    };
    const [total, items] = await listLookbookRecords(prisma, where, base, page, limit);
    response.json({ items: items.map((item) => present(item, storage)), total, page, limit });
  };

  const getLookbook: RequestHandler = async (request, response) => {
    const reference = (staff ? z.uuid() : catalogSlug).safeParse(request.params.reference);
    if (!reference.success) {
      response.status(400).json(errors[400]);
      return;
    }
    const base = lookbookQuery(new Date(), staff);
    const where = staff ? { id: reference.data } : { slug: reference.data };
    const item = await findLookbookRecord(prisma, where, base);
    if (!item) {
      response.status(404).json(errors[404]);
      return;
    }
    response.json(present(item, storage));
  };

  return { listLookbooks, getLookbook };
}
