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

  return { list, ...conversation };
}
