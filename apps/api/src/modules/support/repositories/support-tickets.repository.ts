import type { z } from "zod";
import type { Prisma } from "../../../generated/prisma/client.ts";
import type { filterOwnTickets } from "../schemas/filter-tickets.schema.ts";

export async function listOwnTickets(tx: Prisma.TransactionClient, customerId: string,
  { status, page, limit }: z.infer<typeof filterOwnTickets>) {
  const where = { customerId, status };
  const items = await tx.supportTicket.findMany({
    where, skip: (page - 1) * limit, take: limit, orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { id: true, subject: true, status: true },
  });
  const total = await tx.supportTicket.count({ where });
  return { items, page, limit, total };
}

export function findTicketAuthor(tx: Prisma.TransactionClient, customerId: string) {
  return tx.customer.findFirst({ where: { id: customerId, user: { kind: "CUSTOMER", status: "ACTIVE" } }, select: { userId: true } });
}

export function findTicketOrder(tx: Prisma.TransactionClient, customerId: string, id: string) {
  return tx.order.findFirst({ where: { id, customerId }, select: { id: true } });
}

export function insertSupportTicket(tx: Prisma.TransactionClient, data: {
  customerId: string; authorId: string; orderId?: string; subject: string; body: string;
}) {
  const { authorId, body, ...ticket } = data;
  return tx.supportTicket.create({ data: { ...ticket, messages: { create: { authorId, body } } },
    select: { id: true, status: true } });
}
