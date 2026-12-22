import type { readTicketConversation } from "../repositories/support-tickets.repository.ts";

export function ticketConversationResponse(ticket: NonNullable<Awaited<ReturnType<typeof readTicketConversation>>>) {
  return {
    ...ticket,
    messages: ticket.messages.map(({ author, ...message }) => ({ ...message, author: author.kind === "STAFF" ? "staff" : "customer" })),
  };
}
