import type { z } from "zod";
import type { Prisma } from "../../../generated/prisma/client.ts";
import type { filterOwnTickets, filterStaffTickets } from "../schemas/filter-tickets.schema.ts";
import { ticketScope, type TicketAccess } from "../policies/ticket-access.policy.ts";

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

export async function lockTicketCustomer(tx: Prisma.TransactionClient, customerId: string) {
  await tx.$queryRaw`SELECT id FROM customers WHERE id = ${customerId}::uuid FOR UPDATE`;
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

export async function listStaffTickets(tx: Prisma.TransactionClient, staffId: string,
  { status, assigneeId, q, page, limit }: z.infer<typeof filterStaffTickets>) {
  const where = {
    ...ticketScope({ staffId }), status, assignedTo: assigneeId,
    subject: q ? { contains: q, mode: "insensitive" as const } : undefined,
  };
  const rows = await tx.supportTicket.findMany({
    where, skip: (page - 1) * limit, take: limit, orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { id: true, subject: true, status: true, assignedTo: true },
  });
  const total = await tx.supportTicket.count({ where });
  return { items: rows.map(({ assignedTo, ...row }) => ({ ...row, assigneeId: assignedTo })), page, limit, total };
}

export function readTicketConversation(tx: Prisma.TransactionClient, id: string, access: TicketAccess) {
  return tx.supportTicket.findFirst({ where: { id, ...ticketScope(access) }, select: {
    id: true, subject: true, status: true, messages: {
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: { id: true, body: true, author: { select: { kind: true } } },
    },
  } });
}

export async function lockSupportTicket(tx: Prisma.TransactionClient, id: string) {
  await tx.$queryRaw`SELECT id FROM support_tickets WHERE id = ${id}::uuid FOR UPDATE`;
}

export function findTicketForReply(tx: Prisma.TransactionClient, id: string, access: TicketAccess) {
  return tx.supportTicket.findFirst({ where: { id, ...ticketScope(access) }, select: {
    status: true,
    customer: { select: { userId: true, preferences: true, user: { select: { status: true } } } },
  } });
}

export function canReplyAsStaff(tx: Prisma.TransactionClient, userId: string, sessionId: string) {
  return tx.session.findFirst({ where: {
    id: sessionId, userId, revokedAt: null, expiresAt: { gt: new Date() },
    user: { status: "ACTIVE", kind: "STAFF", roles: { some: {
      role: { permissions: { some: { permission: { code: "support.reply" } } } },
    } } },
  }, select: { id: true } });
}

export function findSupportAssignee(tx: Prisma.TransactionClient, userId: string) {
  return tx.user.findFirst({ where: {
    id: userId, kind: "STAFF", status: "ACTIVE",
    roles: { some: { role: { permissions: { some: { permission: { code: "support.read" } } } } } },
  }, select: { id: true } });
}

export function readTicketLifecycle(tx: Prisma.TransactionClient, id: string) {
  return tx.supportTicket.findUnique({ where: { id }, select: {
    id: true, status: true, assignedTo: true,
    customer: { select: {
      userId: true, preferences: true, user: { select: { status: true } },
      dataRequests: { where: { kind: "deletion", status: "completed" }, take: 1, select: { id: true } },
    } },
  } });
}

export function updateTicketLifecycle(tx: Prisma.TransactionClient, id: string, data: {
  assignedTo?: string | null; status?: string; closedAt?: Date | null;
}) {
  return tx.supportTicket.update({ where: { id }, data, select: { id: true, status: true } });
}
