import type { RequestHandler } from "express";
import { z } from "zod";
import { searchablePagination } from "../../common/schemas/pagination.schema.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { listLocationRecords } from "./locations.repository.ts";
import { activeLocationScope, locationLevels } from "./locations.service.ts";

const locationQuery = searchablePagination.omit({ q: true }).extend({
  level: z.enum(locationLevels).optional(),
  parentId: z.uuid().optional(),
});

export function createLocationsController(prisma: PrismaClient) {
  const listLocations: RequestHandler = async (request, response) => {
    const query = locationQuery.safeParse(request.query);
    if (!query.success || (query.data.level === "division" && query.data.parentId)) {
      response.status(400).json({ error: { code: "INVALID_INPUT", message: "Check request fields" } });
      return;
    }

    const { level, parentId, page, limit } = query.data;
    const where = { ...activeLocationScope(), level, parentId };
    const [total, items] = await listLocationRecords(prisma, where, page, limit);
    response.json({ items, page, limit, total, level: level ?? null, parentId: parentId ?? null });
  };

  return { listLocations };
}
