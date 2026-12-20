import type { RequestHandler } from "express";
import express from "express";
import { z } from "zod";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import type { ImageStorage } from "../../infrastructure/storage/interfaces/storage-provider.interface.ts";
import { CatalogWriteError, writeCatalog } from "../catalog/catalog-write.service.ts";
import { findBannerRecord } from "./banners.repository.ts";
import { presentBanner } from "./dto/banner-response.dto.ts";
import { bannerInput } from "./schemas/banner.schema.ts";

const errors = {
  400: { error: { code: "INVALID_INPUT", message: "Check request fields" } },
  403: { error: { code: "ACCESS_DENIED", message: "Access denied" } },
  404: { error: { code: "NOT_FOUND", message: "Record unavailable" } },
  409: { error: { code: "CONFLICT", message: "Refresh before retrying" } },
};

export function createAdminBannersController(prisma: PrismaClient, storage?: ImageStorage) {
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

  const getBanner: RequestHandler = async (request, response) => {
    const id = z.uuid().safeParse(request.params.id);
    if (!id.success) {
      response.status(400).json(errors[400]);
      return;
    }
    const banner = await findBannerRecord(prisma, id.data);
    if (!banner) {
      response.status(404).json(errors[404]);
      return;
    }
    response.json(presentBanner(banner, storage));
  };

  return { getBanner, write };
}
