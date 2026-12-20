import type { RequestHandler } from "express";
import { z } from "zod";
import { searchablePagination } from "../../common/schemas/pagination.schema.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { findPermissionRecord, listPermissionRecords } from "./permissions.repository.ts";

const invalid = { error: { code: "INVALID_INPUT", message: "Check request fields" } };

const missing = { error: { code: "NOT_FOUND", message: "Record unavailable" } };

export function createPermissionsController(prisma: PrismaClient) {
  const listPermissions: RequestHandler = async (request, response) => {
    const query = searchablePagination.safeParse(request.query);
    if (!query.success) {
      response.status(400).json(invalid);
      return;
    }

    const { page, limit, q } = query.data;
    const where = { code: { contains: q, mode: "insensitive" as const } };
    const [total, items] = await listPermissionRecords(prisma, where, page, limit);
    response.json({ items, total, page, limit });
  };

  const getPermission: RequestHandler = async (request, response) => {
    const id = z.uuid().safeParse(request.params.id);
    if (!id.success) {
      response.status(400).json(invalid);
      return;
    }

    const permission = await findPermissionRecord(prisma, id.data);
    if (!permission) {
      response.status(404).json(missing);
      return;
    }

    response.json(permission);
  };

  return { listPermissions, getPermission };
}
