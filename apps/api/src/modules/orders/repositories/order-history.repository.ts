import type { Prisma, PrismaClient } from "../../../generated/prisma/client.ts";

export const summary = { id: true, number: true, status: true, total: true } as const;

export function listOrderHistoryRecords(prisma: PrismaClient, customerId: string, page: number, limit: number) {
  const where = { customerId, quoteId: { not: null } };
  return prisma.$transaction([
    prisma.order.findMany({
      where, select: summary, orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      skip: (page - 1) * limit, take: limit,
    }),
    prisma.order.count({ where }),
  ], { isolationLevel: "RepeatableRead" });
}

export function findOwnedOrderReceipt(prisma: PrismaClient, id: string, ownership: Prisma.OrderWhereInput[]) {
  return prisma.order.findFirst({
    where: { id, quoteId: { not: null }, OR: ownership },
    select: {
      ...summary, scopedGuestReceipt: true, guestHash: true,
      lines: {
        orderBy: { id: "asc" },
        select: { variantId: true, quantity: true, unitPrice: true },
      },
      events: { select: { status: true }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] },
      shipments: {
        where: { tracking: { not: null } }, select: { tracking: true },
        orderBy: [{ createdAt: "desc" }, { id: "asc" }], take: 1,
      },
    },
  });
}
