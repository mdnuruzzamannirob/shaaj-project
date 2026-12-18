import express from "express";
import { z } from "zod";
import { requireStaffPermission } from "../../common/middleware/permissions.middleware.ts";
import { searchablePagination } from "../../common/schemas/pagination.schema.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import type { SessionConfig } from "../auth/session.routes.ts";
import { updateStaffAccess } from "../roles/roles.controller.ts";

const selection = {
  id: true,
  email: true,
  displayName: true,
  status: true,
  roles: { select: { roleId: true } },
} as const;
const invalid = { error: { code: "INVALID_INPUT", message: "Check request fields" } };

function staffResponse(user: {
  id: string;
  email: string;
  displayName: string | null;
  status: string;
  roles: { roleId: string }[];
}) {
  return {
    id: user.id,
    email: user.email,
    name: user.displayName ?? "",
    roleIds: user.roles.map(({ roleId }) => roleId).sort(),
    active: user.status === "ACTIVE",
  };
}

export function createStaffRouter(prisma: PrismaClient, config: SessionConfig): express.Router {
  const router = express.Router();
  const requireRead = requireStaffPermission(prisma, config, "users.read");

  router.get("/", requireRead, async (request, response) => {
    const query = searchablePagination.safeParse(request.query);
    if (!query.success) {
      response.status(400).json(invalid);
      return;
    }

    const { page, limit, q } = query.data;
    const where = {
      kind: "STAFF",
      OR: [
        { email: { contains: q, mode: "insensitive" as const } },
        { displayName: { contains: q, mode: "insensitive" as const } },
      ],
    };
    const [total, items] = await prisma.$transaction([
      prisma.user.count({ where }),
      prisma.user.findMany({
        where,
        select: selection,
        orderBy: [{ email: "asc" }, { id: "asc" }],
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);
    response.json({ items: items.map(staffResponse), total, page, limit });
  });

  router.get("/:id", requireRead, async (request, response) => {
    const id = z.uuid().safeParse(request.params.id);
    if (!id.success) {
      response.status(400).json(invalid);
      return;
    }

    const user = await prisma.user.findUnique({ where: { id: id.data, kind: "STAFF" }, select: selection });
    if (!user) {
      response.status(404).json({ error: { code: "NOT_FOUND", message: "Record unavailable" } });
      return;
    }

    response.json(staffResponse(user));
  });

  router.patch(
    "/:id",
    requireStaffPermission(prisma, config, "users.update", true),
    express.json({ limit: "16kb" }),
    updateStaffAccess(prisma, "updateStaff"),
  );
  return router;
}
