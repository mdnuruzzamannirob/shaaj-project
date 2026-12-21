import type { RequestHandler } from "express";
import { z } from "zod";
import { searchablePagination } from "../../common/schemas/pagination.schema.ts";
import { accessDenied } from "../../common/middleware/permissions.middleware.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { orderIdempotencyKey } from "../orders/schemas/cancel-order.schema.ts";
import { ProcurementWriteError } from "../procurement/procurement-write.ts";
import { listCustomerNotices, markCustomerNoticeRead } from "./notifications.repository.ts";
import { updateNotificationPreferences } from "./schemas/update-preferences.schema.ts";
import { readPreferences, updatePreferences } from "./services/notification-preference.service.ts";

const errors = {
  400: { error: { code: "INVALID_INPUT", message: "Check request fields" } },
  403: accessDenied,
  404: { error: { code: "NOT_FOUND", message: "Record unavailable" } },
  409: { error: { code: "CONFLICT", message: "Refresh before retrying" } },
};

const pagination = searchablePagination.omit({ q: true });
const noticeId = z.uuid().transform((value) => value.toLowerCase());

export function createNotificationsController(prisma: PrismaClient) {
  const preferences: RequestHandler = async (_request, response) => {
    try {
      response.json(await readPreferences(prisma, response.locals.customerId));
    } catch (error) {
      if (!(error instanceof ProcurementWriteError)) throw error;
      response.status(error.status).json(errors[error.status]);
    }
  };
  const update: RequestHandler = async (request, response) => {
    const key = orderIdempotencyKey.safeParse(request.get("Idempotency-Key"));
    const input = updateNotificationPreferences.safeParse(request.body);
    if (!key.success || !input.success) { response.status(400).json(errors[400]); return; }
    try {
      response.json(await updatePreferences(prisma, response.locals.customerId, key.data, input.data));
    } catch (error) {
      if (!(error instanceof ProcurementWriteError)) throw error;
      response.status(error.status).json(errors[error.status]);
    }
  };
  const list: RequestHandler = async (request, response) => {
    const query = pagination.safeParse(request.query);
    if (!query.success) { response.status(400).json(errors[400]); return; }
    response.json(await listCustomerNotices(prisma, response.locals.customerId, query.data.page, query.data.limit));
  };
  const read: RequestHandler = async (request, response) => {
    const id = noticeId.safeParse(request.params.id);
    if (!id.success) { response.status(400).json(errors[400]); return; }
    const result = await markCustomerNoticeRead(prisma, response.locals.customerId, id.data);
    if (!result) { response.status(404).json(errors[404]); return; }
    response.json({ message: "Request accepted" });
  };
  return { preferences, update, list, read };
}
