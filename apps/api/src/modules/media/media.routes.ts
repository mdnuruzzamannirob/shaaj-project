import express from "express";
import { z } from "zod";
import { requireStaffPermission } from "../../common/middleware/permissions.middleware.ts";
import { searchablePagination } from "../../common/schemas/pagination.schema.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import type { ImageStorage } from "../../infrastructure/storage/interfaces/storage-provider.interface.ts";
import type { SessionConfig } from "../auth/session.routes.ts";
import { InvalidImageError, maxSourceLength } from "./image-processing.service.ts";
import { createMedia, MediaWriteError } from "./media.service.ts";

const inputSchema = z.strictObject({
  source: z.string().max(maxSourceLength),
  altText: z.string().trim().min(1).max(300),
});
const errors = {
  400: { error: { code: "INVALID_INPUT", message: "Check request fields" } },
  403: { error: { code: "ACCESS_DENIED", message: "Access denied" } },
  404: { error: { code: "NOT_FOUND", message: "Record unavailable" } },
  409: { error: { code: "CONFLICT", message: "Refresh before retrying" } },
  503: { error: { code: "UNAVAILABLE", message: "Media storage is unavailable" } },
};
const selection = { id: true, objectKey: true, altText: true, variants: true } as const;
const rendition = z.object({ name: z.string(), key: z.string(), width: z.number(), height: z.number() });

export function createMediaRouter(prisma: PrismaClient, config: SessionConfig, storage?: ImageStorage): express.Router {
  const router = express.Router();
  const requireRead = requireStaffPermission(prisma, config, "media.read");
  const unavailable: express.RequestHandler = (_request, response, next) => {
    if (storage) next();
    else response.status(503).json(errors[503]);
  };

  function publicFields(row: { id: string; objectKey: string; altText: string; variants: unknown }) {
    const parsed = z.array(rendition).parse(row.variants);
    return {
      id: row.id,
      altText: row.altText,
      url: storage!.publicUrl(row.objectKey),
      renditions: parsed.map(({ key, ...variant }) => ({ ...variant, url: storage!.publicUrl(key) })),
    };
  }

  router.get("/", requireRead, unavailable, async (request, response) => {
    const query = searchablePagination.safeParse(request.query);
    if (!query.success) {
      response.status(400).json(errors[400]);
      return;
    }
    const { q, page, limit } = query.data;
    const where = { altText: { contains: q, mode: "insensitive" as const } };
    const [total, records] = await prisma.$transaction([
      prisma.media.count({ where }),
      prisma.media.findMany({
        where, select: selection, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (page - 1) * limit, take: limit,
      }),
    ]);
    response.json({ items: records.map(publicFields), total, page, limit });
  });

  router.get("/:id", requireRead, unavailable, async (request, response) => {
    const id = z.uuid().safeParse(request.params.id);
    if (!id.success) {
      response.status(400).json(errors[400]);
      return;
    }
    const record = await prisma.media.findUnique({ where: { id: id.data }, select: selection });
    if (!record) {
      response.status(404).json(errors[404]);
      return;
    }
    response.json(publicFields(record));
  });

  router.post("/", requireStaffPermission(prisma, config, "media.create", true), unavailable,
    express.json({ limit: "7mb", inflate: false }), async (request, response) => {
      const key = z.string().trim().min(1).max(100).safeParse(request.get("Idempotency-Key"));
      const parsed = inputSchema.safeParse(request.body);
      if (!key.success || !parsed.success) {
        response.status(400).json(errors[400]);
        return;
      }

      try {
        response.json(await createMedia(prisma, storage!, response.locals.staffActor, key.data, parsed.data));
      } catch (error) {
        if (error instanceof InvalidImageError) response.status(400).json(errors[400]);
        else if (error instanceof MediaWriteError) response.status(error.status).json(errors[error.status]);
        else throw error;
      }
    },
  );
  return router;
}
