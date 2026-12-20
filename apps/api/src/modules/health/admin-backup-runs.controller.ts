import type { RequestHandler } from "express";
import { Prisma, type PrismaClient } from "../../generated/prisma/client.ts";
import { listBackupRunRecords } from "../../infrastructure/backup/backup-run.repository.ts";
import { backupRunPage } from "./dto/backup-run-response.dto.ts";
import { dateLength, dayMs, rangeStart, runQuery } from "./schemas/filter-backup-runs.schema.ts";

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
      const [total, items] = await listBackupRunRecords(prisma, where, page, limit);
      response.json(backupRunPage(items, page, limit, total));
    } catch (error) {
      if (error instanceof Prisma.PrismaClientInitializationError) {
        response.status(503).json({ error: { code: "UNAVAILABLE", message: "Service unavailable" } });
        return;
      }
      throw error;
    }
  };
}
