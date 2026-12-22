import type { Prisma } from "../../../generated/prisma/client.ts";

export type TicketAccess = { customerId: string } | { staffId: string };

export function ticketScope(access: TicketAccess): Prisma.SupportTicketWhereInput {
  return "customerId" in access ? { customerId: access.customerId }
    : { OR: [{ assignedTo: null }, { assignedTo: access.staffId }] };
}
