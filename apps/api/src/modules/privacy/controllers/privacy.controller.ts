import { listDataRequests } from "../repositories/data-requests.repository.ts";
import { filterOwnDataRequestsSchema } from "../schemas/filter-data-requests.schema.ts";
import type { SessionConfig } from "../../../config/jwt.config.ts";
import { createDataRequestSchema, privacyId, privacyRequestKey } from "../schemas/create-data-request.schema.ts";
import {
  DataRequestError, downloadScopedExport, issueExportLink, submitDataRequest,
} from "../services/data-request.service.ts";
import type { RequestHandler } from "express";
import { z } from "zod";
import type { PrismaClient } from "../../../generated/prisma/client.ts";
import { consentPurposes, PrivacyRequestError, readPreferences, recordPreference } from "../services/consent.service.ts";

const errors = {
  400: { error: { code: "INVALID_INPUT", message: "Check request fields" } },
  403: { error: { code: "ACCESS_DENIED", message: "Access denied" } },
  404: { error: { code: "NOT_FOUND", message: "Record unavailable" } },
  409: { error: { code: "CONFLICT", message: "Refresh before retrying" } },
  503: { error: { code: "UNAVAILABLE", message: "Privacy preferences are unavailable" } },
};

const body = z.strictObject({
  granted: z.boolean(),
  policyVersion: z.string().min(1).max(60),
});

export function createPrivacyController(prisma: PrismaClient, config: SessionConfig) {
  const getPreferences: RequestHandler = async (_request, response) => {
    try {
      response.json(await readPreferences(prisma, response.locals.customerUserId));
    } catch (error) {
      if (!(error instanceof PrivacyRequestError)) throw error;
      response.status(error.status).json(errors[error.status]);
    }
  };

  const updateConsent: RequestHandler = async (request, response) => {
    const purpose = z.enum(consentPurposes).safeParse(request.params.purpose);
    const preference = body.safeParse(request.body);
    if (!purpose.success || !preference.success) {
      response.status(400).json(errors[400]);
      return;
    }
    try {
      response.json(await recordPreference(prisma, response.locals.customerUserId, purpose.data, preference.data));
    } catch (error) {
      if (!(error instanceof PrivacyRequestError)) throw error;
      response.status(error.status).json(errors[error.status]);
    }
  };

  const listRequests: RequestHandler = async (request, response) => {
    const filter = filterOwnDataRequestsSchema.safeParse(request.query);
    if (!filter.success) {
      response.status(400).json(errors[400]);
      return;
    }
    const { status, page, limit } = filter.data;
    response.json(await listDataRequests(prisma, {
      customer: { userId: response.locals.customerUserId }, status,
    }, page, limit, true));
  };

  const submitRequest: RequestHandler = async (request, response) => {
    const input = createDataRequestSchema.safeParse(request.body);
    const key = privacyRequestKey.safeParse(request.get("Idempotency-Key"));
    if (!input.success || !key.success) {
      response.status(400).json(errors[400]);
      return;
    }
    try {
      response.json(await submitDataRequest(prisma, response.locals.privacySession, input.data.kind, key.data));
    } catch (error) {
      if (!(error instanceof DataRequestError)) throw error;
      response.status(error.status).json(errors[error.status]);
    }
  };

  const getDownloadLink: RequestHandler = async (request, response) => {
    const id = privacyId.safeParse(request.params.id);
    if (!id.success) {
      response.status(400).json(errors[400]);
      return;
    }
    try {
      response.json(await issueExportLink(prisma, config.key, response.locals.privacySession, id.data));
    } catch (error) {
      if (!(error instanceof DataRequestError)) throw error;
      response.status(error.status).json(errors[error.status]);
    }
  };

  const getExport: RequestHandler = async (request, response) => {
    const id = privacyId.safeParse(request.params.id);
    const proof = z.string().min(1).max(2048).safeParse(request.query.proof);
    if (!id.success || !proof.success) {
      response.status(400).json(errors[400]);
      return;
    }
    try {
      const exportData = await downloadScopedExport(prisma, config.key, response.locals.privacySession, id.data, proof.data);
      response.attachment("shaaj-personal-data.json");
      response.type("json").send(JSON.stringify(exportData, (_key, value) =>
        typeof value === "bigint" ? value.toString() : value));
    } catch (error) {
      if (!(error instanceof DataRequestError)) throw error;
      response.status(error.status).json(errors[error.status]);
    }
  };

  return { getPreferences, updateConsent, listRequests, submitRequest, getDownloadLink, getExport };
}
