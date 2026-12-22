import { createHash } from "node:crypto";
import type { z } from "zod";
import type { PrismaClient } from "../../../generated/prisma/client.ts";
import { findOrderOperationRetry, recordOrderOperationRetry } from "../../orders/repositories/orders.repository.ts";
import { findTicketAuthor, findTicketOrder, insertSupportTicket, listOwnTickets, listStaffTickets, lockTicketCustomer } from "../repositories/support-tickets.repository.ts";
import type { filterOwnTickets, filterStaffTickets } from "../schemas/filter-tickets.schema.ts";
import type { createTicketInput } from "../schemas/create-ticket.schema.ts";

export function readOwnSupportTickets(prisma: PrismaClient, customerId: string, query: z.infer<typeof filterOwnTickets>) {
  return prisma.$transaction((tx) => listOwnTickets(tx, customerId, query), { isolationLevel: "RepeatableRead" });
}

export function readStaffSupportTickets(prisma: PrismaClient, staffId: string, query: z.infer<typeof filterStaffTickets>) {
  return prisma.$transaction((tx) => listStaffTickets(tx, staffId, query), { isolationLevel: "RepeatableRead" });
}

export function openSupportTicket(prisma: PrismaClient, customerId: string, key: string, input: z.infer<typeof createTicketInput>) {
  const scope = `support-ticket:${customerId}`;
  const requestHash = createHash("sha256").update(JSON.stringify(input)).digest("hex");
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${JSON.stringify([scope, key])}, 0))`;
    await lockTicketCustomer(tx, customerId);
    const author = await findTicketAuthor(tx, customerId);
    if (!author || (input.orderId && !await findTicketOrder(tx, customerId, input.orderId))) return { status: 403 } as const;

    const now = new Date();
    const prior = await findOrderOperationRetry(tx, scope, key);
    if (prior && prior.expiresAt > now) {
      return prior.requestHash === requestHash ? { status: 200, body: prior.result } as const : { status: 409 } as const;
    }

    const result = await insertSupportTicket(tx, { ...input, customerId, authorId: author.userId });
    await recordOrderOperationRetry(tx, { scope, key, requestHash, result, expiresAt: new Date(now.getTime() + 86_400_000) });
    return { status: 200, body: result } as const;
  });
}
