import type { RequestHandler } from "express";
import { z } from "zod";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { CatalogWriteError, writeCatalog } from "../catalog/catalog-write.service.ts";
import { lookbookInput } from "./schemas/lookbook.schema.ts";

const invalid = { error: { code: "INVALID_INPUT", message: "Check request fields" } };
const errors = {
  400: invalid,
  403: { error: { code: "ACCESS_DENIED", message: "Access denied" } },
  404: { error: { code: "NOT_FOUND", message: "Record unavailable" } },
  409: { error: { code: "CONFLICT", message: "Refresh before retrying" } },
};

export function writeLookbook(prisma: PrismaClient, update: boolean): RequestHandler {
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
