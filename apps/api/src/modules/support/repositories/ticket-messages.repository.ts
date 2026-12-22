import type { Prisma } from "../../../generated/prisma/client.ts";

export function insertTicketMessage(tx: Prisma.TransactionClient, ticketId: string, authorId: string, body: string) {
  return tx.supportMessage.create({ data: { ticketId, authorId, body }, select: { id: true } });
}
