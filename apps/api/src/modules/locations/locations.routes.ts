import express from "express";
import { z } from "zod";
import { searchablePagination } from "../../common/schemas/pagination.schema.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { activeLocationScope, locationLevels } from "./locations.service.ts";

const locationQuery = searchablePagination.omit({ q: true }).extend({
  level: z.enum(locationLevels).optional(),
  parentId: z.uuid().optional(),
});

export function createLocationsRouter(prisma: PrismaClient): express.Router {
  const router = express.Router();

  router.get("/", async (request, response) => {
    const query = locationQuery.safeParse(request.query);
    if (!query.success || (query.data.level === "division" && query.data.parentId)) {
      response.status(400).json({ error: { code: "INVALID_INPUT", message: "Check request fields" } });
      return;
    }

    const { level, parentId, page, limit } = query.data;
    const where = { ...activeLocationScope(), level, parentId };
    const [total, items] = await prisma.$transaction([
      prisma.location.count({ where }),
      prisma.location.findMany({
        where,
        select: { id: true, name: true, code: true, level: true, parentId: true, active: true },
        orderBy: [{ name: "asc" }, { code: "asc" }],
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);
    response.json({ items, page, limit, total, level: level ?? null, parentId: parentId ?? null });
  });

  return router;
}
