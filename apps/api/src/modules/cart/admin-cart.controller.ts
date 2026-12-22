import { z } from "zod";
import { reminderInactivityMs } from "../../config/cart-recovery.config.ts";
import { orderIdempotencyKey } from "../orders/schemas/cancel-order.schema.ts";
import { ProcurementWriteError } from "../procurement/procurement-write.ts";
import { isCartReminderEligible, queueCartReminder } from "./services/cart-reminder.service.ts";
import type { RequestHandler } from "express";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { listAbandonedCarts } from "./repositories/abandoned-cart.repository.ts";
import { filterAbandonedCarts } from "./schemas/filter-abandoned-carts.schema.ts";

export function createAdminCartController(prisma: PrismaClient): RequestHandler {
  return async (request, response) => {
    const query = filterAbandonedCarts.safeParse(request.query);
    if (!query.success) { response.status(400).json({ error: { code: "INVALID_INPUT", message: "Check request fields" } }); return; }
    const result = await listAbandonedCarts(prisma, query.data);
    const cutoff = Date.now() - reminderInactivityMs;
    const items = await Promise.all(result.items.map(async (episode) => ({
      ...episode,
      reminderEligible: episode.status === "detected" && episode.reminderState === "not_queued" && Number(episode.activityAt) <= cutoff
        && await isCartReminderEligible(prisma, episode.id),
    })));
    response.json({ ...result, items });
  };
}


const reminderId = z.uuid().transform((value) => value.toLowerCase());

export function createQueueCartReminderController(prisma: PrismaClient): RequestHandler {
  return async (request, response) => {
    const id = reminderId.safeParse(request.params.id);
    const key = orderIdempotencyKey.safeParse(request.get("Idempotency-Key"));
    if (!id.success || !key.success) {
      response.status(400).json({ error: { code: "INVALID_INPUT", message: "Check request fields" } });
      return;
    }

    try {
      await queueCartReminder(prisma, response.locals.staffActor, id.data, key.data);
      response.json({ message: "Reminder queued" });
    } catch (error) {
      if (!(error instanceof ProcurementWriteError)) throw error;
      const errors = {
        400: { code: "INVALID_INPUT", message: "Check request fields" },
        403: { code: "ACCESS_DENIED", message: "Access denied" },
        404: { code: "NOT_FOUND", message: "Record unavailable" },
        409: { code: "CONFLICT", message: "Refresh before retrying" },
      };
      response.status(error.status).json({ error: errors[error.status] });
    }
  };
}
