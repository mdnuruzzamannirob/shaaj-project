import type { RequestHandler } from "express";
import { z } from "zod";
import { searchablePagination } from "../../common/schemas/pagination.schema.ts";
import { Prisma, type PrismaClient } from "../../generated/prisma/client.ts";

const dateFilter = z.union([z.iso.date(), z.iso.datetime({ offset: true })]);
const dateLength = 10;
const dayMs = 24 * 60 * 60 * 1000;

const runQuery = searchablePagination.omit({ q: true }).extend({
  kind: z.enum(["backup", "restore_drill"]).optional(),
  status: z.enum(["running", "completed", "verified", "failed"]).optional(),
  from: dateFilter.optional(),
  to: dateFilter.optional(),
});

function rangeStart(date?: string): Date | undefined {
  if (!date) return;
  return new Date(date.length === dateLength ? `${date}T00:00:00+06:00` : date);
}

export function listBackupRuns(prisma: PrismaClient): RequestHandler {
  return async (request, response) => {
    const query = runQuery.safeParse(request.query);
    const invalid = { error: { code: "INVALID_INPUT", message: "Check request fields" } };
    if (!query.success) {
      response.status(400).json(invalid);
      return;
    }

    const { kind, status, from, to, page, limit } = query.data;
    const start = rangeStart(from);
    const end = rangeStart(to);
    const dateOnlyEnd = to?.length === dateLength;
    const exclusiveEnd = end && dateOnlyEnd ? new Date(end.getTime() + dayMs) : undefined;
    if (start && end && (exclusiveEnd ? start >= exclusiveEnd : start > end)) {
      response.status(400).json(invalid);
      return;
    }

    const where = {
      kind,
      status,
      startedAt: { gte: start, lt: exclusiveEnd, lte: dateOnlyEnd ? undefined : end },
    };
    try {
      const [total, items] = await prisma.$transaction([
        prisma.backupRun.count({ where }),
        prisma.backupRun.findMany({
          where,
          select: { id: true, kind: true, status: true, completedAt: true },
          orderBy: [{ startedAt: "desc" }, { id: "desc" }],
          skip: (page - 1) * limit,
          take: limit,
        }),
      ]);
      response.json({ items, page, limit, total });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientInitializationError) {
        response.status(503).json({ error: { code: "UNAVAILABLE", message: "Service unavailable" } });
        return;
      }
      throw error;
    }
  };
}
