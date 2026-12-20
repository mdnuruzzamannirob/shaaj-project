import type { RequestHandler } from "express";
import { searchablePagination } from "../../common/schemas/pagination.schema.ts";
import type { Prisma, PrismaClient } from "../../generated/prisma/client.ts";
import { catalogSlug } from "../categories/schemas/create-category.schema.ts";
import { findPublicCollectionRecord, listPublicCollectionRecords } from "./collections.repository.ts";
import { publishedBy } from "./collections.service.ts";

const pageInput = searchablePagination.omit({ q: true });

function publicCollection(now: Date): Prisma.CollectionWhereInput {
  return {
    startsAt: { lte: now },
    OR: [{ endsAt: null }, { endsAt: { gt: now } }],
    items: { some: { product: publishedBy(now) } },
  };
}

export function createCollectionsController(prisma: PrismaClient) {
  const invalid = { error: { code: "INVALID_INPUT", message: "Check request fields" } };

  const listCollections: RequestHandler = async (request, response) => {
    const query = pageInput.safeParse(request.query);
    if (!query.success) {
      response.status(400).json(invalid);
      return;
    }

    const { page, limit } = query.data;
    const now = new Date();
    const where = publicCollection(now);
    const [total, items] = await listPublicCollectionRecords(prisma, where, now, page, limit);
    response.json({ items, total, page, limit });
  };

  const getCollection: RequestHandler = async (request, response) => {
    const slug = catalogSlug.safeParse(request.params.slug);
    if (!slug.success) {
      response.status(400).json(invalid);
      return;
    }

    const now = new Date();
    const collection = await findPublicCollectionRecord(prisma, slug.data, publicCollection(now), now);
    if (!collection) {
      response.status(404).json({ error: { code: "NOT_FOUND", message: "Record unavailable" } });
      return;
    }
    response.json(collection);
  };

  return { listCollections, getCollection };
}
