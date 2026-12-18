import express from "express";
import { z } from "zod";
import { requireStaffPermission } from "../../common/middleware/permissions.middleware.ts";
import { searchablePagination } from "../../common/schemas/pagination.schema.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import type { SessionConfig } from "../auth/session.routes.ts";
import { updateStaffAccess } from "./roles.controller.ts";

const selection = {
  id: true,
  name: true,
  permissions: { select: { permission: { select: { code: true } } } },
} as const;
const invalid = { error: { code: "INVALID_INPUT", message: "Check request fields" } };
const missing = { error: { code: "NOT_FOUND", message: "Record unavailable" } };

function roleResponse(role: {
  id: string;
  name: string;
  permissions: { permission: { code: string } }[];
}) {
  return { id: role.id, name: role.name, permissions: role.permissions.map(({ permission }) => permission.code).sort() };
}

export function createRolesRouter(prisma: PrismaClient, config: SessionConfig): express.Router {
  const router = express.Router();
  const requireRead = requireStaffPermission(prisma, config, "roles.read");

  router.get("/", requireRead, async (request, response) => {
    const query = searchablePagination.safeParse(request.query);
    if (!query.success) {
      response.status(400).json(invalid);
      return;
    }

    const { page, limit, q } = query.data;
    const where = { name: { contains: q, mode: "insensitive" as const } };
    const [total, items] = await prisma.$transaction([
      prisma.role.count({ where }),
      prisma.role.findMany({
        where,
        select: selection,
        orderBy: [{ name: "asc" }, { id: "asc" }],
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);
    response.json({ items: items.map(roleResponse), total, page, limit });
  });

  router.get("/:id", requireRead, async (request, response) => {
    const id = z.uuid().safeParse(request.params.id);
    if (!id.success) {
      response.status(400).json(invalid);
      return;
    }

    const role = await prisma.role.findUnique({ where: { id: id.data }, select: selection });
    if (!role) {
      response.status(404).json(missing);
      return;
    }

    response.json(roleResponse(role));
  });

  const json = express.json({ limit: "16kb" });
  router.post("/", requireStaffPermission(prisma, config, "roles.create", true), json, updateStaffAccess(prisma, "createRole"));
  router.patch("/:id", requireStaffPermission(prisma, config, "roles.update", true), json, updateStaffAccess(prisma, "updateRole"));

  return router;
}
