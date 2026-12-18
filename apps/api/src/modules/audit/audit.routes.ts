import express from "express";
import { z } from "zod";
import { requireStaffPermission } from "../../common/middleware/permissions.middleware.ts";
import { searchablePagination } from "../../common/schemas/pagination.schema.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import type { SessionConfig } from "../auth/session.routes.ts";

const selection = {
  id: true, createdAt: true, actorId: true, action: true, target: true, reason: true,
  actor: { select: { displayName: true } },
} as const;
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

export function createAuditRouter(prisma: PrismaClient, config: SessionConfig): express.Router {
  const router = express.Router();
  const requireRead = requireStaffPermission(prisma, config, "audit.read");

  router.get("/", requireRead, async (request, response) => {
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
    const [total, items] = await prisma.$transaction([
      prisma.audit.count({ where }),
      prisma.audit.findMany({
        where, select: selection, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (page - 1) * limit, take: limit,
      }),
    ]);
    response.json({ items: items.map(auditResponse), total, page, limit });
  });

  router.get("/:id", requireRead, async (request, response) => {
    const id = z.uuid().safeParse(request.params.id);
    if (!id.success) {
      response.status(400).json(invalid);
      return;
    }

    const event = await prisma.audit.findUnique({ where: { id: id.data }, select: selection });
    if (!event) {
      response.status(404).json({ error: { code: "NOT_FOUND", message: "Record unavailable" } });
      return;
    }
    response.json(auditResponse(event));
  });

  return router;
}
