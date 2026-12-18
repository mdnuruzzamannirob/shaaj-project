import express from "express";
import { searchablePagination } from "../../common/schemas/pagination.schema.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { listPublicSettings } from "./settings.service.ts";

export function createSettingsRouter(prisma: PrismaClient): express.Router {
  const router = express.Router();

  router.get("/", async (request, response) => {
    const query = searchablePagination.omit({ q: true }).safeParse(request.query);
    if (!query.success) {
      response.status(400).json({ error: { code: "INVALID_INPUT", message: "Check request fields" } });
      return;
    }
    const { page, limit } = query.data;
    response.json(await listPublicSettings(prisma, page, limit));
  });

  return router;
}
