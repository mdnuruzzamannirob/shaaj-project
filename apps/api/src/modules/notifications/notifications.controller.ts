import type { RequestHandler } from "express";
import { accessDenied } from "../../common/middleware/permissions.middleware.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { orderIdempotencyKey } from "../orders/schemas/cancel-order.schema.ts";
import { ProcurementWriteError } from "../procurement/procurement-write.ts";
import { updateNotificationPreferences } from "./schemas/update-preferences.schema.ts";
import { readPreferences, updatePreferences } from "./services/notification-preference.service.ts";

const errors = {
  400: { error: { code: "INVALID_INPUT", message: "Check request fields" } },
  403: accessDenied,
  404: { error: { code: "NOT_FOUND", message: "Record unavailable" } },
  409: { error: { code: "CONFLICT", message: "Refresh before retrying" } },
};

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
  return { preferences, update };
}
