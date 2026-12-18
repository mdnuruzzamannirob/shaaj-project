import express from "express";
import { z } from "zod";
import { requireStaffPermission } from "../../common/middleware/permissions.middleware.ts";
import { searchablePagination } from "../../common/schemas/pagination.schema.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import type { SessionConfig } from "../auth/session.routes.ts";
import { CatalogWriteError, writeCatalog } from "../products/products.service.ts";
import { sizeGuideInput } from "./schemas/create-size-guide.schema.ts";

const selection = { id: true, name: true, unit: true, rows: true } as const;
const errors = {
  400: { error: { code: "INVALID_INPUT", message: "Check request fields" } },
  403: { error: { code: "ACCESS_DENIED", message: "Access denied" } },
  404: { error: { code: "NOT_FOUND", message: "Record unavailable" } },
  409: { error: { code: "CONFLICT", message: "Refresh before retrying" } },
};

function browse(prisma: PrismaClient, staff: boolean): express.RequestHandler {
  return async (request, response) => {
    const query = (staff ? searchablePagination : searchablePagination.omit({ q: true })).safeParse(request.query);
    if (!query.success) {
      response.status(400).json(errors[400]);
      return;
    }

    const { page, limit } = query.data;
    const q = "q" in query.data ? String(query.data.q) : "";
    const where = { name: { contains: q, mode: "insensitive" as const } };
    const [total, items] = await prisma.$transaction([
      prisma.sizeGuide.count({ where }),
      prisma.sizeGuide.findMany({
        where, select: selection, orderBy: [{ name: "asc" }, { id: "asc" }], skip: (page - 1) * limit, take: limit,
      }),
    ]);
    response.json({ items, total, page, limit });
  };
}

export function createSizeGuidesRouter(prisma: PrismaClient): express.Router {
  const router = express.Router();
  router.get("/", browse(prisma, false));
  return router;
}

export function createAdminSizeGuidesRouter(prisma: PrismaClient, config: SessionConfig): express.Router {
  const router = express.Router();
  const requireRead = requireStaffPermission(prisma, config, "size-guides.read");
  router.get("/", requireRead, browse(prisma, true));

  router.get("/:id", requireRead, async (request, response) => {
    const id = z.uuid().safeParse(request.params.id);
    if (!id.success) {
      response.status(400).json(errors[400]);
      return;
    }
    const guide = await prisma.sizeGuide.findUnique({ where: { id: id.data }, select: selection });
    if (!guide) {
      response.status(404).json(errors[404]);
      return;
    }
    response.json(guide);
  });

  function write(update: boolean): express.RequestHandler {
    return async (request, response) => {
      const key = z.string().trim().min(1).max(100).safeParse(request.get("Idempotency-Key"));
      const id = z.uuid().safeParse(request.params.id);
      const input = sizeGuideInput.safeParse(request.body);
      if (!key.success || !input.success || (update && !id.success)) {
        response.status(400).json(errors[400]);
        return;
      }

      try {
        response.json(await writeCatalog(
          prisma, response.locals.staffActor, key.data, { entity: "size-guide", data: input.data }, id.data,
        ));
      } catch (error) {
        if (!(error instanceof CatalogWriteError)) throw error;
        response.status(error.status).json(errors[error.status]);
      }
    };
  }

  const json = express.json({ limit: "64kb" });
  router.post("/", requireStaffPermission(prisma, config, "size-guides.create", true), json, write(false));
  router.patch("/:id", requireStaffPermission(prisma, config, "size-guides.update", true), json, write(true));
  return router;
}
