import type { RequestHandler } from "express";
import { z } from "zod";
import { searchablePagination } from "../../common/schemas/pagination.schema.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { findRoleRecord, listRoleRecords } from "./roles.repository.ts";

import { emailSchema } from "../auth/schemas/register.schema.ts";
import { type AccessMutation, mutateStaffAccess, StaffAccessError } from "./roles.service.ts";

const name = z.string().trim().min(1).max(120);
const permissionCodes = z.array(z.string().min(1).max(100)).max(100)
  .refine((codes) => new Set(codes).size === codes.length);
const staffRoleIds = z.array(z.uuid()).max(50).refine((ids) => new Set(ids).size === ids.length);
const roleBody = z.strictObject({ name, permissions: permissionCodes });
const staffBody = z.strictObject({ name, email: emailSchema, roleIds: staffRoleIds, active: z.boolean() });
const keySchema = z.string().trim().min(1).max(100);
const errorBody = {
  400: { error: { code: "INVALID_INPUT", message: "Check request fields" } },
  403: { error: { code: "ACCESS_DENIED", message: "Access denied" } },
  404: { error: { code: "NOT_FOUND", message: "Record unavailable" } },
  409: { error: { code: "CONFLICT", message: "Refresh before retrying" } },
};

export function updateStaffAccess(
  prisma: PrismaClient,
  kind: AccessMutation["kind"],
): RequestHandler {
  return async (request, response) => {
    const key = keySchema.safeParse(request.get("Idempotency-Key"));
    const id = z.uuid().safeParse(request.params.id);
    const body = kind === "updateStaff" ? staffBody.safeParse(request.body) : roleBody.safeParse(request.body);

    if (!key.success || !body.success || (kind !== "createRole" && !id.success)) {
      response.status(400).json(errorBody[400]);
      return;
    }

    const input: AccessMutation = "active" in body.data
      ? { kind: "updateStaff", id: id.data!, ...body.data }
      : kind === "createRole"
        ? { kind, ...body.data }
        : { kind: "updateRole", id: id.data!, ...body.data };

    try {
      response.json(await mutateStaffAccess(prisma, response.locals.staffActor, key.data, input));
    } catch (error) {
      if (!(error instanceof StaffAccessError)) throw error;
      response.status(error.status).json(errorBody[error.status]);
    }
  };
}

const invalid = { error: { code: "INVALID_INPUT", message: "Check request fields" } };

const missing = { error: { code: "NOT_FOUND", message: "Record unavailable" } };

function roleResponse(role: {
  id: string;
  name: string;
  permissions: { permission: { code: string } }[];
}) {
  return { id: role.id, name: role.name, permissions: role.permissions.map(({ permission }) => permission.code).sort() };
}

export function createRolesController(prisma: PrismaClient) {
  const listRoles: RequestHandler = async (request, response) => {
    const query = searchablePagination.safeParse(request.query);
    if (!query.success) {
      response.status(400).json(invalid);
      return;
    }

    const { page, limit, q } = query.data;
    const where = { name: { contains: q, mode: "insensitive" as const } };
    const [total, items] = await listRoleRecords(prisma, where, page, limit);
    response.json({ items: items.map(roleResponse), total, page, limit });
  };

  const getRole: RequestHandler = async (request, response) => {
    const id = z.uuid().safeParse(request.params.id);
    if (!id.success) {
      response.status(400).json(invalid);
      return;
    }

    const role = await findRoleRecord(prisma, id.data);
    if (!role) {
      response.status(404).json(missing);
      return;
    }

    response.json(roleResponse(role));
  };

  return { listRoles, getRole };
}
