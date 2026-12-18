import express from "express";
import { z } from "zod";
import { requireStaffPermission } from "../../common/middleware/permissions.middleware.ts";
import { searchablePagination } from "../../common/schemas/pagination.schema.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import type { SessionConfig } from "../auth/session.routes.ts";
import { categoryInput } from "../categories/schemas/create-category.schema.ts";
import { type CatalogInput, CatalogWriteError, writeCatalog } from "./products.service.ts";
import { bulkProductInput } from "./schemas/bulk-update-products.schema.ts";
import { productEditInput } from "./schemas/update-product.schema.ts";
import { draftInput } from "./schemas/create-product.schema.ts";

const errors = {
  400: { error: { code: "INVALID_INPUT", message: "Check request fields" } },
  403: { error: { code: "ACCESS_DENIED", message: "Access denied" } },
  404: { error: { code: "NOT_FOUND", message: "Record unavailable" } },
  409: { error: { code: "CONFLICT", message: "Refresh before retrying" } },
};
const productQuery = searchablePagination.extend({ status: z.enum(["draft", "published", "archived"]).optional() });

export function createCatalogRouter(prisma: PrismaClient, config: SessionConfig): express.Router {
  const router = express.Router();
  const json = express.json({ limit: "64kb" });

  router.get("/products", requireStaffPermission(prisma, config, "products.read"), async (request, response) => {
    const query = productQuery.safeParse(request.query);
    if (!query.success) {
      response.status(400).json(errors[400]);
      return;
    }

    const { q, status, page, limit } = query.data;
    const where = { status, slug: { contains: q, mode: "insensitive" as const } };
    const [total, products] = await prisma.$transaction([
      prisma.product.count({ where }),
      prisma.product.findMany({
        where, select: { id: true, slug: true, names: true, featured: true, status: true },
        orderBy: { slug: "asc" }, skip: (page - 1) * limit, take: limit,
      }),
    ]);
    response.json({ items: products.map((product) => ({ ...product, price: null })), total, page, limit });
  });

  router.get("/products/:id", requireStaffPermission(prisma, config, "products.read"), async (request, response) => {
    const id = z.uuid().safeParse(request.params.id);
    if (!id.success) {
      response.status(400).json(errors[400]);
      return;
    }

    const product = await prisma.product.findUnique({
      where: { id: id.data },
      select: {
        id: true, slug: true, names: true, descriptions: true, details: true,
        status: true, featured: true, sizeGuideId: true, publishedAt: true,
        categories: { select: { categoryId: true } },
        media: { select: { mediaId: true }, orderBy: { position: "asc" } },
      },
    });
    if (!product) {
      response.status(404).json(errors[404]);
      return;
    }

    const { categories, media, ...draft } = product;
    response.json({ ...draft, categoryIds: categories.map(({ categoryId }) => categoryId).sort(), mediaIds: media.map(({ mediaId }) => mediaId) });
  });

  router.get("/categories", requireStaffPermission(prisma, config, "categories.read"), async (request, response) => {
    const query = searchablePagination.safeParse(request.query);
    if (!query.success) {
      response.status(400).json(errors[400]);
      return;
    }

    const { q, page, limit } = query.data;
    const where = { slug: { contains: q, mode: "insensitive" as const } };
    const [total, items] = await prisma.$transaction([
      prisma.category.count({ where }),
      prisma.category.findMany({
        where, select: { id: true, slug: true, names: true, parentId: true, featured: true },
        orderBy: { slug: "asc" }, skip: (page - 1) * limit, take: limit,
      }),
    ]);
    response.json({ items, total, page, limit });
  });

  router.get("/categories/:id", requireStaffPermission(prisma, config, "categories.read"), async (request, response) => {
    const id = z.uuid().safeParse(request.params.id);
    if (!id.success) {
      response.status(400).json(errors[400]);
      return;
    }

    const category = await prisma.category.findUnique({
      where: { id: id.data }, select: { id: true, slug: true, names: true, parentId: true, featured: true },
    });
    if (!category) {
      response.status(404).json(errors[404]);
      return;
    }
    response.json(category);
  });

  function write(entity: "category" | "product", update: boolean): express.RequestHandler {
    return async (request, response) => {
      const key = z.string().trim().min(1).max(100).safeParse(request.get("Idempotency-Key"));
      const id = z.uuid().safeParse(request.params.id);
      const input: CatalogInput | null = entity === "product"
        ? parseProduct(request.body, update)
        : parseCategory(request.body);

      if (!key.success || !input || (update && !id.success)) {
        response.status(400).json(errors[400]);
        return;
      }

      try {
        response.json(await writeCatalog(prisma, response.locals.staffActor, key.data, input, id.data));
      } catch (error) {
        if (!(error instanceof CatalogWriteError)) throw error;
        response.status(error.status).json(errors[error.status]);
      }
    };
  }

  router.post("/products", requireStaffPermission(prisma, config, "products.create", true), json, write("product", false));
  router.patch("/products/batch", requireStaffPermission(prisma, config, "products.update", true), json, async (request, response) => {
    const key = z.string().trim().min(1).max(100).safeParse(request.get("Idempotency-Key"));
    const input = bulkProductInput.safeParse(request.body);
    if (!key.success || !input.success) {
      response.status(400).json(errors[400]);
      return;
    }

    try {
      response.json(await writeCatalog(prisma, response.locals.staffActor, key.data, { entity: "product-batch", data: input.data }));
    } catch (error) {
      if (!(error instanceof CatalogWriteError)) throw error;
      response.status(error.status).json(errors[error.status]);
    }
  });

  router.patch("/products/:id", requireStaffPermission(prisma, config, "products.update", true), json, write("product", true));
  router.post("/categories", requireStaffPermission(prisma, config, "categories.create", true), json, write("category", false));
  router.patch("/categories/:id", requireStaffPermission(prisma, config, "categories.update", true), json, write("category", true));
  return router;
}

function parseProduct(input: unknown, update: boolean): CatalogInput | null {
  const draft = (update ? productEditInput : draftInput).safeParse(input);
  return draft.success ? { entity: "product", data: draft.data } : null;
}

function parseCategory(input: unknown): CatalogInput | null {
  const category = categoryInput.safeParse(input);
  return category.success ? { entity: "category", data: category.data } : null;
}
