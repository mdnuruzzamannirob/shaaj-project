import express from "express";
import { z } from "zod";
import { requireStaffPermission } from "../../common/middleware/permissions.middleware.ts";
import { searchablePagination } from "../../common/schemas/pagination.schema.ts";
import type { Prisma, PrismaClient } from "../../generated/prisma/client.ts";
import type { ImageStorage } from "../../infrastructure/storage/interfaces/storage-provider.interface.ts";
import type { SessionConfig } from "../auth/session.routes.ts";
import { CatalogWriteError, writeCatalog } from "../products/products.service.ts";
import { bannerInput } from "./schemas/banner.schema.ts";

const errors = {
  400: { error: { code: "INVALID_INPUT", message: "Check request fields" } },
  403: { error: { code: "ACCESS_DENIED", message: "Access denied" } },
  404: { error: { code: "NOT_FOUND", message: "Record unavailable" } },
  409: { error: { code: "CONFLICT", message: "Refresh before retrying" } },
};
const selection = {
  id: true, mediaId: true, target: true, position: true, startsAt: true, endsAt: true,
  media: { select: { objectKey: true, altText: true } },
} as const;

function present(
  { media, ...banner }: Prisma.BannerGetPayload<{ select: typeof selection }>,
  storage?: ImageStorage,
) {
  return { ...banner, imageUrl: storage?.publicUrl(media.objectKey) ?? null, altText: media.altText };
}

function browse(prisma: PrismaClient, staff: boolean, storage?: ImageStorage): express.RequestHandler {
  return async (request, response) => {
    const query = (staff ? searchablePagination : searchablePagination.omit({ q: true })).safeParse(request.query);
    if (!query.success) {
      response.status(400).json(errors[400]);
      return;
    }
    const { page, limit } = query.data;
    const now = new Date();
    const where: Prisma.BannerWhereInput = staff
      ? { target: { contains: "q" in query.data ? String(query.data.q) : "", mode: "insensitive" } }
      : { startsAt: { lte: now }, OR: [{ endsAt: null }, { endsAt: { gt: now } }] };
    const [total, items] = await prisma.$transaction([
      prisma.banner.count({ where }),
      prisma.banner.findMany({
        where, select: selection, orderBy: [{ position: "asc" }, { id: "asc" }], skip: (page - 1) * limit, take: limit,
      }),
    ]);
    response.json({ items: items.map((item) => present(item, storage)), total, page, limit });
  };
}

export function createBannersRouter(prisma: PrismaClient, storage?: ImageStorage): express.Router {
  const router = express.Router();
  router.get("/", browse(prisma, false, storage));
  return router;
}

export function createAdminBannersRouter(prisma: PrismaClient, config: SessionConfig, storage?: ImageStorage): express.Router {
  const router = express.Router();
  const read = requireStaffPermission(prisma, config, "banners.read");
  router.get("/", read, browse(prisma, true, storage));
  router.get("/:id", read, async (request, response) => {
    const id = z.uuid().safeParse(request.params.id);
    if (!id.success) {
      response.status(400).json(errors[400]);
      return;
    }
    const banner = await prisma.banner.findUnique({ where: { id: id.data }, select: selection });
    if (!banner) {
      response.status(404).json(errors[404]);
      return;
    }
    response.json(present(banner, storage));
  });

  function write(update: boolean): express.RequestHandler {
    return async (request, response) => {
      const key = z.string().trim().min(1).max(100).safeParse(request.get("Idempotency-Key"));
      const id = z.uuid().safeParse(request.params.id);
      const parsed = bannerInput.safeParse(request.body);
      if (!key.success || !parsed.success || (update && !id.success)) {
        response.status(400).json(errors[400]);
        return;
      }

      try {
        response.json(await writeCatalog(
          prisma, response.locals.staffActor, key.data, { entity: "banner", data: parsed.data }, id.data,
        ));
      } catch (error) {
        if (!(error instanceof CatalogWriteError)) throw error;
        response.status(error.status).json(errors[error.status]);
      }
    };
  }

  const json = express.json({ limit: "8kb" });
  router.post("/", requireStaffPermission(prisma, config, "banners.create", true), json, write(false));
  router.patch("/:id", requireStaffPermission(prisma, config, "banners.update", true), json, write(true));
  return router;
}
