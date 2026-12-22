import { createHash } from "node:crypto";
import type { PrismaClient } from "../../../generated/prisma/client.ts";
import { recordStaffMutation } from "../../audit/audit.service.ts";
import { queueSupportInboxNotice } from "../../notifications/listeners/ticket-replied.listener.ts";
import { findOrderOperationRetry, recordOrderOperationRetry } from "../../orders/repositories/orders.repository.ts";
import { ticketConversationResponse } from "../dto/ticket-response.dto.ts";
import type { TicketAccess } from "../policies/ticket-access.policy.ts";
import { canReplyAsStaff, findTicketAuthor, findTicketForReply, lockSupportTicket, readTicketConversation } from "../repositories/support-tickets.repository.ts";
import { insertTicketMessage } from "../repositories/ticket-messages.repository.ts";

export type ReplyActor = { customerId: string } | { staffId: string; sessionId: string };

export async function readSupportConversation(prisma: PrismaClient, id: string, access: TicketAccess) {
  const ticket = await prisma.$transaction((tx) => readTicketConversation(tx, id, access), { isolationLevel: "RepeatableRead" });
  return ticket && ticketConversationResponse(ticket);
}

export function replyToTicket(prisma: PrismaClient, actor: ReplyActor, ticketId: string, key: string, body: string) {
  const scope = `support-reply:${"staffId" in actor ? actor.staffId : actor.customerId}:${ticketId}`;
  const requestHash = createHash("sha256").update(body).digest("hex");
  return prisma.$transaction(async (tx) => {
    await lockSupportTicket(tx, ticketId);
    const authorId = "staffId" in actor
      ? await canReplyAsStaff(tx, actor.staffId, actor.sessionId) && actor.staffId
      : (await findTicketAuthor(tx, actor.customerId))?.userId;
    if (!authorId) return { status: 403 } as const;
    const ticket = await findTicketForReply(tx, ticketId, actor);
    if (!ticket) return { status: 404 } as const;

    const now = new Date();
    const prior = await findOrderOperationRetry(tx, scope, key);
    if (prior && prior.expiresAt > now) {
      return prior.requestHash === requestHash ? { status: 200, body: prior.result } as const : { status: 409 } as const;
    }
    if (ticket.status === "closed") return { status: 409 } as const;

    const result = await insertTicketMessage(tx, ticketId, authorId, body);
    if ("staffId" in actor) {
      await recordStaffMutation(tx, authorId, "support.reply", `support-tickets/${ticketId}`);
      await queueSupportInboxNotice(tx, ticket.customer, `support.reply:${result.id}`, "SHAAJ support replied to your ticket.");
    }
    await recordOrderOperationRetry(tx, { scope, key, requestHash, result, expiresAt: new Date(now.getTime() + 86_400_000) });
    return { status: 200, body: result } as const;
  });
}
