import express from "express";
import { searchablePagination } from "../../common/schemas/pagination.schema.ts";
import type { Prisma, PrismaClient } from "../../generated/prisma/client.ts";
import type { ImageStorage } from "../../infrastructure/storage/interfaces/storage-provider.interface.ts";
import { listBannerRecords } from "./banners.repository.ts";
import { presentBanner } from "./dto/banner-response.dto.ts";

const errors = {
  400: { error: { code: "INVALID_INPUT", message: "Check request fields" } },
  403: { error: { code: "ACCESS_DENIED", message: "Access denied" } },
  404: { error: { code: "NOT_FOUND", message: "Record unavailable" } },
  409: { error: { code: "CONFLICT", message: "Refresh before retrying" } },
};

export function browse(prisma: PrismaClient, staff: boolean, storage?: ImageStorage): express.RequestHandler {
  return async (request, response) => {
    const query = (staff ? searchablePagination : searchablePagination.omit({ q: true })).safeParse(request.query);
    if (!query.success) {
      response.status(400).json(errors[400]);
      return;
    }
    const { page, limit } = query.data;
    const now = new Date();
    const where: Prisma.BannerWhereInput = staff
      ? { target: { contains: "q" in query.data ? String(query.data.q) : "", mode: "insensitive" } }
      : { startsAt: { lte: now }, OR: [{ endsAt: null }, { endsAt: { gt: now } }] };
    const [total, items] = await listBannerRecords(prisma, where, page, limit);
    response.json({ items: items.map((item) => presentBanner(item, storage)), total, page, limit });
  };
}
