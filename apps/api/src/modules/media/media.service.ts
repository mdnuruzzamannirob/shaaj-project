import { createHash } from "node:crypto";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import type { ImageStorage } from "../../infrastructure/storage/interfaces/storage-provider.interface.ts";
import { recordStaffMutation } from "../audit/audit.service.ts";
import { renderImage } from "./image-processing.service.ts";

export class MediaWriteError extends Error {
  readonly status: 403 | 409 | 503;
  constructor(status: 403 | 409 | 503) {
    super("Media request could not be completed");
    this.status = status;
  }
}

export async function createMedia(
  prisma: PrismaClient,
  storage: ImageStorage,
  actor: { userId: string; sessionId: string },
  key: string,
  input: { source: string; altText: string },
) {
  const scope = `${actor.userId}:media:create`;
  const requestHash = createHash("sha256").update(JSON.stringify(input)).digest("hex");
  const lockKey = `${scope}:${key}`;
  const where = { scope_key: { scope, key } };
  const prior = await prisma.idempotency.findUnique({ where });
  if (prior && prior.expiresAt > new Date()) {
    if (prior.requestHash !== requestHash) throw new MediaWriteError(409);
    return prior.result;
  }

  const images = await renderImage(input.source);
  const prefix = createHash("sha256").update(JSON.stringify([lockKey, requestHash])).digest("hex");
  const variants = images.map(({ name, width, height }) => ({
    name, width, height, key: `catalog/${prefix}/${name}.webp`,
  }));

  return prisma.$transaction(async (transaction) => {
    await transaction.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))`;
    const active = await transaction.session.findFirst({
      where: {
        id: actor.sessionId, userId: actor.userId, revokedAt: null, expiresAt: { gt: new Date() },
        user: {
          kind: "STAFF", status: "ACTIVE",
          roles: { some: { role: { permissions: { some: { permission: { code: "media.create" } } } } } },
        },
      },
      select: { id: true },
    });
    if (!active) throw new MediaWriteError(403);

    const existing = await transaction.idempotency.findUnique({ where });
    if (existing && existing.expiresAt > new Date()) {
      if (existing.requestHash !== requestHash) throw new MediaWriteError(409);
      return existing.result;
    }
    if (existing) await transaction.idempotency.delete({ where });

    const objectKey = variants[0].key;
    const uploaded = await transaction.media.findUnique({ where: { objectKey }, select: { id: true } });
    if (!uploaded) {
      const uploads = await Promise.allSettled(
        variants.map(({ key: object }, index) => storage.putImage(object, images[index].data)),
      );
      if (uploads.some(({ status }) => status === "rejected")) throw new MediaWriteError(503);
    }

    const result = uploaded ?? await transaction.media.create({
      data: { objectKey, mime: "image/webp", bytes: images[0].data.length, altText: input.altText, variants },
      select: { id: true },
    });
    if (!uploaded) await recordStaffMutation(transaction, actor.userId, "media.create", `media/${result.id}`);
    await transaction.idempotency.create({
      data: { scope, key, requestHash, result, expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000) },
    });
    return result;
  }, { timeout: 25_000 });
}
