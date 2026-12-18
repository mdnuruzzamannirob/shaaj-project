import express from "express";
import { z } from "zod";
import { requireStaffPermission } from "../../common/middleware/permissions.middleware.ts";
import { searchablePagination } from "../../common/schemas/pagination.schema.ts";
import type { Prisma, PrismaClient } from "../../generated/prisma/client.ts";
import type { ImageStorage } from "../../infrastructure/storage/interfaces/storage-provider.interface.ts";
import type { SessionConfig } from "../auth/session.routes.ts";
import { catalogSlug } from "../categories/schemas/create-category.schema.ts";
import { CatalogWriteError, writeCatalog } from "../products/products.service.ts";
import { publicProduct } from "../products/services/publication.service.ts";
import { lookbookInput } from "./schemas/lookbook.schema.ts";

const errors = {
  400: { error: { code: "INVALID_INPUT", message: "Check request fields" } },
  403: { error: { code: "ACCESS_DENIED", message: "Access denied" } },
  404: { error: { code: "NOT_FOUND", message: "Record unavailable" } },
  409: { error: { code: "CONFLICT", message: "Refresh before retrying" } },
};

function lookbookQuery(now: Date, staff: boolean) {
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

export function createLookbooksRouter(prisma: PrismaClient, storage?: ImageStorage, config?: SessionConfig): express.Router {
  const router = express.Router();
  const staff = !!config;
  const read: express.RequestHandler = config
    ? requireStaffPermission(prisma, config, "lookbooks.read")
    : (_request, _response, next) => next();

  router.get("/", read, async (request, response) => {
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
    const [total, items] = await prisma.$transaction([
      prisma.lookbook.count({ where }),
      prisma.lookbook.findMany({
        where, select: base.select, orderBy: [{ publishedAt: { sort: "desc", nulls: "last" } }, { slug: "asc" }],
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);
    response.json({ items: items.map((item) => present(item, storage)), total, page, limit });
  });

  router.get("/:reference", read, async (request, response) => {
    const reference = (staff ? z.uuid() : catalogSlug).safeParse(request.params.reference);
    if (!reference.success) {
      response.status(400).json(errors[400]);
      return;
    }
    const base = lookbookQuery(new Date(), staff);
    const where = staff ? { id: reference.data } : { slug: reference.data };
    const item = await prisma.lookbook.findFirst({ where: { ...base.where, ...where }, select: base.select });
    if (!item) {
      response.status(404).json(errors[404]);
      return;
    }
    response.json(present(item, storage));
  });

  if (config) {
    const json = express.json({ limit: "48kb" });

    function write(update: boolean): express.RequestHandler {
      return async (request, response) => {
        const key = z.string().trim().min(1).max(100).safeParse(request.get("Idempotency-Key"));
        const id = z.uuid().safeParse(request.params.id);
        const parsed = lookbookInput.safeParse(request.body);
        if (!key.success || !parsed.success || (update && !id.success)) {
          response.status(400).json(errors[400]);
          return;
        }
        try {
          response.json(await writeCatalog(
            prisma, response.locals.staffActor, key.data, { entity: "lookbook", data: parsed.data }, id.data,
          ));
        } catch (error) {
          if (!(error instanceof CatalogWriteError)) throw error;
          response.status(error.status).json(errors[error.status]);
        }
      };
    }

    router.post("/", requireStaffPermission(prisma, config, "lookbooks.create", true), json, write(false));
    router.patch("/:id", requireStaffPermission(prisma, config, "lookbooks.update", true), json, write(true));
  }
  return router;
}
