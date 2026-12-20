import type { RequestHandler } from "express";
import express from "express";
import { z } from "zod";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { CatalogWriteError, writeCatalog } from "../catalog/catalog-write.service.ts";
import { sizeGuideInput } from "./schemas/create-size-guide.schema.ts";
import { findSizeGuideRecord } from "./size-guides.repository.ts";

const errors = {
  400: { error: { code: "INVALID_INPUT", message: "Check request fields" } },
  403: { error: { code: "ACCESS_DENIED", message: "Access denied" } },
  404: { error: { code: "NOT_FOUND", message: "Record unavailable" } },
  409: { error: { code: "CONFLICT", message: "Refresh before retrying" } },
};

export function createAdminSizeGuidesController(prisma: PrismaClient) {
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

  const getSizeGuide: RequestHandler = async (request, response) => {
    const id = z.uuid().safeParse(request.params.id);
    if (!id.success) {
      response.status(400).json(errors[400]);
      return;
    }
    const guide = await findSizeGuideRecord(prisma, id.data);
    if (!guide) {
      response.status(404).json(errors[404]);
      return;
    }
    response.json(guide);
  };

  return { getSizeGuide, write };
}
