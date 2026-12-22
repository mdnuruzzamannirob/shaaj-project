import type { RequestHandler } from "express";
import type { PrismaClient } from "../../../generated/prisma/client.ts";
import { orderIdempotencyKey } from "../../orders/schemas/cancel-order.schema.ts";
import { listOwnTickets } from "../repositories/support-tickets.repository.ts";
import { createTicketInput } from "../schemas/create-ticket.schema.ts";
import { filterOwnTickets } from "../schemas/filter-tickets.schema.ts";
import { openSupportTicket } from "../services/support.service.ts";

const errors = {
  400: { error: { code: "INVALID_INPUT", message: "Check request fields" } },
  403: { error: { code: "ACCESS_DENIED", message: "Access denied" } },
  409: { error: { code: "CONFLICT", message: "Refresh before retrying" } },
};

export function createSupportController(prisma: PrismaClient) {
  const list: RequestHandler = async (request, response) => {
    const query = filterOwnTickets.safeParse(request.query);
    if (!query.success) { response.status(400).json(errors[400]); return; }
    const result = await prisma.$transaction((tx) => listOwnTickets(tx, response.locals.customerId, query.data),
      { isolationLevel: "RepeatableRead" });
    response.json(result);
  };

  const create: RequestHandler = async (request, response) => {
    const input = createTicketInput.safeParse(request.body);
    const key = orderIdempotencyKey.safeParse(request.get("Idempotency-Key"));
    if (!input.success || !key.success) { response.status(400).json(errors[400]); return; }
    const result = await openSupportTicket(prisma, response.locals.customerId, key.data, input.data);
    if (result.status !== 200) { response.status(result.status).json(errors[result.status]); return; }
    response.json(result.body);
  };

  return { list, create };
}
