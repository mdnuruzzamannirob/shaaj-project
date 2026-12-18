import express from "express";
import { searchablePagination } from "../../common/schemas/pagination.schema.ts";
import type { Prisma, PrismaClient } from "../../generated/prisma/client.ts";
import { catalogSlug } from "../categories/schemas/create-category.schema.ts";
import { publishedBy } from "./collections.service.ts";

export const collectionSelection = {
  id: true, slug: true, names: true, featured: true, startsAt: true, endsAt: true,
} as const;
export const orderedItems = { select: { productId: true, position: true }, orderBy: { position: "asc" } } as const;

const pageInput = searchablePagination.omit({ q: true });

function publicCollection(now: Date): Prisma.CollectionWhereInput {
  return {
    startsAt: { lte: now },
    OR: [{ endsAt: null }, { endsAt: { gt: now } }],
    items: { some: { product: publishedBy(now) } },
  };
}

export function createCollectionsRouter(prisma: PrismaClient): express.Router {
  const router = express.Router();
  const invalid = { error: { code: "INVALID_INPUT", message: "Check request fields" } };

  router.get("/", async (request, response) => {
    const query = pageInput.safeParse(request.query);
    if (!query.success) {
      response.status(400).json(invalid);
      return;
    }

    const { page, limit } = query.data;
    const now = new Date();
    const where = publicCollection(now);
    const [total, items] = await prisma.$transaction([
      prisma.collection.count({ where }),
      prisma.collection.findMany({
        where,
        select: { ...collectionSelection, items: { ...orderedItems, where: { product: publishedBy(now) } } },
        orderBy: [{ featured: "desc" }, { startsAt: "desc" }, { slug: "asc" }],
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);
    response.json({ items, total, page, limit });
  });

  router.get("/:slug", async (request, response) => {
    const slug = catalogSlug.safeParse(request.params.slug);
    if (!slug.success) {
      response.status(400).json(invalid);
      return;
    }

    const now = new Date();
    const collection = await prisma.collection.findFirst({
      where: { slug: slug.data, ...publicCollection(now) },
      select: { ...collectionSelection, items: { ...orderedItems, where: { product: publishedBy(now) } } },
    });
    if (!collection) {
      response.status(404).json({ error: { code: "NOT_FOUND", message: "Record unavailable" } });
      return;
    }
    response.json(collection);
  });
  return router;
}
