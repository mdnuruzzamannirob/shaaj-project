import type { RequestHandler } from "express";
import { z } from "zod";
import { searchablePagination } from "../../common/schemas/pagination.schema.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { findStaffRecord, listStaffRecords } from "./users.repository.ts";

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

export function createStaffController(prisma: PrismaClient) {
  const listStaff: RequestHandler = async (request, response) => {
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
    const [total, items] = await listStaffRecords(prisma, where, page, limit);
    response.json({ items: items.map(staffResponse), total, page, limit });
  };

  const getStaff: RequestHandler = async (request, response) => {
    const id = z.uuid().safeParse(request.params.id);
    if (!id.success) {
      response.status(400).json(invalid);
      return;
    }

    const user = await findStaffRecord(prisma, id.data);
    if (!user) {
      response.status(404).json({ error: { code: "NOT_FOUND", message: "Record unavailable" } });
      return;
    }

    response.json(staffResponse(user));
  };

  return { listStaff, getStaff };
}
