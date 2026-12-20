import express from "express";
import { searchablePagination } from "../../common/schemas/pagination.schema.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { listSizeGuideRecords } from "./size-guides.repository.ts";

const errors = {
  400: { error: { code: "INVALID_INPUT", message: "Check request fields" } },
  403: { error: { code: "ACCESS_DENIED", message: "Access denied" } },
  404: { error: { code: "NOT_FOUND", message: "Record unavailable" } },
  409: { error: { code: "CONFLICT", message: "Refresh before retrying" } },
};

export function browse(prisma: PrismaClient, staff: boolean): express.RequestHandler {
  return async (request, response) => {
    const query = (staff ? searchablePagination : searchablePagination.omit({ q: true })).safeParse(request.query);
    if (!query.success) {
      response.status(400).json(errors[400]);
      return;
    }

    const { page, limit } = query.data;
    const q = "q" in query.data ? String(query.data.q) : "";
    const where = { name: { contains: q, mode: "insensitive" as const } };
    const [total, items] = await listSizeGuideRecords(prisma, where, page, limit);
    response.json({ items, total, page, limit });
  };
}
