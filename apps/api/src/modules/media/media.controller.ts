import type { RequestHandler } from "express";
import { z } from "zod";
import { searchablePagination } from "../../common/schemas/pagination.schema.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import type { ImageStorage } from "../../infrastructure/storage/interfaces/storage-provider.interface.ts";
import { InvalidImageError, maxSourceLength } from "./image-processing.service.ts";
import { findMediaRecord, listMediaRecords } from "./media.repository.ts";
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

const rendition = z.object({ name: z.string(), key: z.string(), width: z.number(), height: z.number() });

export function createMediaController(prisma: PrismaClient, storage?: ImageStorage) {
  function publicFields(row: { id: string; objectKey: string; altText: string; variants: unknown }) {
    const parsed = z.array(rendition).parse(row.variants);
    return {
      id: row.id,
      altText: row.altText,
      url: storage!.publicUrl(row.objectKey),
      renditions: parsed.map(({ key, ...variant }) => ({ ...variant, url: storage!.publicUrl(key) })),
    };
  }

  const listMedia: RequestHandler = async (request, response) => {
    const query = searchablePagination.safeParse(request.query);
    if (!query.success) {
      response.status(400).json(errors[400]);
      return;
    }
    const { q, page, limit } = query.data;
    const where = { altText: { contains: q, mode: "insensitive" as const } };
    const [total, records] = await listMediaRecords(prisma, where, page, limit);
    response.json({ items: records.map(publicFields), total, page, limit });
  };

  const getMedia: RequestHandler = async (request, response) => {
    const id = z.uuid().safeParse(request.params.id);
    if (!id.success) {
      response.status(400).json(errors[400]);
      return;
    }
    const record = await findMediaRecord(prisma, id.data);
    if (!record) {
      response.status(404).json(errors[404]);
      return;
    }
    response.json(publicFields(record));
  };

  const upload: RequestHandler = async (request, response) => {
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
  };

  return { listMedia, getMedia, upload, publicFields };
}
