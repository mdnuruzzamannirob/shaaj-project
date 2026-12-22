import type { RequestHandler } from "express";
import type { PrismaClient } from "../../../generated/prisma/client.ts";
import { listDataRequests, readDataRequest } from "../repositories/data-requests.repository.ts";
import { privacyId, privacyRequestKey } from "../schemas/create-data-request.schema.ts";
import { filterDataRequestsSchema } from "../schemas/filter-data-requests.schema.ts";
import { resolveDataRequestSchema } from "../schemas/resolve-data-request.schema.ts";
import { DataRequestError, resolveAccessRequest } from "../services/data-request.service.ts";

const errors = {
  400: { error: { code: "INVALID_INPUT", message: "Check request fields" } },
  403: { error: { code: "ACCESS_DENIED", message: "Access denied" } },
  404: { error: { code: "NOT_FOUND", message: "Record unavailable" } },
  409: { error: { code: "CONFLICT", message: "Refresh before retrying" } },
};

export function createAdminPrivacyController(prisma: PrismaClient) {
  const list: RequestHandler = async (request, response) => {
    const filter = filterDataRequestsSchema.safeParse(request.query);
    if (!filter.success) {
      response.status(400).json(errors[400]);
      return;
    }
    const { kind, status, from, to, page, limit } = filter.data;
    const where = {
      kind, status, createdAt: { gte: from ? new Date(from) : undefined, lte: to ? new Date(to) : undefined },
    };
    response.json(await listDataRequests(prisma, where, page, limit));
  };

  const detail: RequestHandler = async (request, response) => {
    const id = privacyId.safeParse(request.params.id);
    if (!id.success) {
      response.status(400).json(errors[400]);
      return;
    }
    const record = await readDataRequest(prisma, id.data);
    if (!record) {
      response.status(404).json(errors[404]);
      return;
    }
    response.json(record);
  };

  const resolve: RequestHandler = async (request, response) => {
    const id = privacyId.safeParse(request.params.id);
    const key = privacyRequestKey.safeParse(request.get("Idempotency-Key"));
    const input = resolveDataRequestSchema.safeParse(request.body);
    if (!id.success || !key.success || !input.success) {
      response.status(400).json(errors[400]);
      return;
    }
    try {
      response.json(await resolveAccessRequest(prisma, id.data, response.locals.staffActor.userId, key.data, input.data));
    } catch (error) {
      if (!(error instanceof DataRequestError)) throw error;
      response.status(error.status).json(errors[error.status]);
    }
  };

  return { list, detail, resolve };
}
