import type { RequestHandler } from "express";
import type { PrismaClient } from "../../../generated/prisma/client.ts";
import { orderIdempotencyKey } from "../../orders/schemas/cancel-order.schema.ts";
import { createTicketInput } from "../schemas/create-ticket.schema.ts";
import { replyTicketInput, supportTicketId } from "../schemas/reply-ticket.schema.ts";
import { readSupportConversation, replyToTicket, type ReplyActor } from "../services/ticket-message.service.ts";
import { filterOwnTickets } from "../schemas/filter-tickets.schema.ts";
import { openSupportTicket, readOwnSupportTickets } from "../services/support.service.ts";

const errors = {
  400: { error: { code: "INVALID_INPUT", message: "Check request fields" } },
  403: { error: { code: "ACCESS_DENIED", message: "Access denied" } },
  404: { error: { code: "NOT_FOUND", message: "Record unavailable" } },
  409: { error: { code: "CONFLICT", message: "Refresh before retrying" } },
};

export function createSupportController(prisma: PrismaClient) {
  const list: RequestHandler = async (request, response) => {
    const query = filterOwnTickets.safeParse(request.query);
    if (!query.success) { response.status(400).json(errors[400]); return; }
    const result = await readOwnSupportTickets(prisma, response.locals.customerId, query.data);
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


export function createTicketConversationController(prisma: PrismaClient, actor: (locals: Record<string, unknown>) => ReplyActor) {
  const detail: RequestHandler = async (request, response) => {
    const id = supportTicketId.safeParse(request.params.id);
    if (!id.success) { response.status(400).json(errors[400]); return; }
    const result = await readSupportConversation(prisma, id.data, actor(response.locals));
    if (!result) { response.status(404).json(errors[404]); return; }
    response.json(result);
  };

  const reply: RequestHandler = async (request, response) => {
    const id = supportTicketId.safeParse(request.params.id);
    const input = replyTicketInput.safeParse(request.body);
    const key = orderIdempotencyKey.safeParse(request.get("Idempotency-Key"));
    if (!id.success || !key.success || !input.success) { response.status(400).json(errors[400]); return; }
    const result = await replyToTicket(prisma, actor(response.locals), id.data, key.data, input.data.body);
    if (result.status !== 200) { response.status(result.status).json(errors[result.status]); return; }
    response.json(result.body);
  };
  return { detail, reply };
}
