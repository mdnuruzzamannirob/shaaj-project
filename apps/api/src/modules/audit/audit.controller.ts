import type { RequestHandler } from "express";
import { z } from "zod";
import { searchablePagination } from "../../common/schemas/pagination.schema.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { findAuditRecord, listAuditRecords } from "./audit.repository.ts";

const invalid = { error: { code: "INVALID_INPUT", message: "Check request fields" } };

function auditResponse(row: {
  id: string;
  createdAt: Date;
  actorId: string;
  action: string;
  target: string;
  reason: string;
  actor: { displayName: string | null };
}) {
  const { actor, ...event } = row;
  return { ...event, actor: actor.displayName ?? "Staff" };
}

export function createAuditController(prisma: PrismaClient) {
  const listAudit: RequestHandler = async (request, response) => {
    const query = searchablePagination.safeParse(request.query);
    if (!query.success) {
      response.status(400).json(invalid);
      return;
    }

    const { page, limit, q } = query.data;
    const where = {
      OR: [
        { action: { contains: q, mode: "insensitive" as const } },
        { target: { contains: q, mode: "insensitive" as const } },
      ],
    };
    const [total, items] = await listAuditRecords(prisma, where, page, limit);
    response.json({ items: items.map(auditResponse), total, page, limit });
  };

  const getAudit: RequestHandler = async (request, response) => {
    const id = z.uuid().safeParse(request.params.id);
    if (!id.success) {
      response.status(400).json(invalid);
      return;
    }

    const event = await findAuditRecord(prisma, id.data);
    if (!event) {
      response.status(404).json({ error: { code: "NOT_FOUND", message: "Record unavailable" } });
      return;
    }
    response.json(auditResponse(event));
  };

  return { listAudit, getAudit };
}
