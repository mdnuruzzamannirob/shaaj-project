import { orderIdempotencyKey } from "../../orders/schemas/cancel-order.schema.ts";
import { ProcurementWriteError } from "../../procurement/procurement-write.ts";
import { supportTicketId } from "../schemas/reply-ticket.schema.ts";
import { updateTicketInput } from "../schemas/update-ticket-status.schema.ts";
import { changeTicketLifecycle } from "../services/ticket-status.service.ts";
import type { RequestHandler } from "express";
import type { PrismaClient } from "../../../generated/prisma/client.ts";
import { filterStaffTickets } from "../schemas/filter-tickets.schema.ts";
import { readStaffSupportTickets } from "../services/support.service.ts";
import { createTicketConversationController } from "./support.controller.ts";

export function createAdminSupportController(prisma: PrismaClient) {
  const conversation = createTicketConversationController(prisma, (locals) => {
    const actor = locals.staffActor as { userId: string; sessionId: string };
    return { staffId: actor.userId, sessionId: actor.sessionId };
  });

  const list: RequestHandler = async (request, response) => {
    const query = filterStaffTickets.safeParse(request.query);
    if (!query.success) {
      response.status(400).json({ error: { code: "INVALID_INPUT", message: "Check request fields" } });
      return;
    }
    response.json(await readStaffSupportTickets(prisma, response.locals.staffActor.userId, query.data));
  };

  const update: RequestHandler = async (request, response) => {
    const id = supportTicketId.safeParse(request.params.id);
    const input = updateTicketInput.safeParse(request.body);
    const key = orderIdempotencyKey.safeParse(request.get("Idempotency-Key"));
    const errors = {
      400: { error: { code: "INVALID_INPUT", message: "Check request fields" } },
      403: { error: { code: "ACCESS_DENIED", message: "Access denied" } },
      404: { error: { code: "NOT_FOUND", message: "Record unavailable" } },
      409: { error: { code: "CONFLICT", message: "Refresh before retrying" } },
    };
    if (!id.success || !input.success || !key.success) {
      response.status(400).json(errors[400]);
      return;
    }

    try {
      response.json(await changeTicketLifecycle(prisma, response.locals.staffActor, id.data, key.data, input.data));
    } catch (error) {
      if (!(error instanceof ProcurementWriteError)) throw error;
      response.status(error.status).json(errors[error.status]);
    }
  };
  return { list, update, ...conversation };
}
