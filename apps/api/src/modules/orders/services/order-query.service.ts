import type { Prisma, PrismaClient } from "../../../generated/prisma/client.ts";

const summary = { id: true, number: true, status: true, total: true } as const;

function summaryResponse(order: Prisma.OrderGetPayload<{ select: typeof summary }>) {
  return { id: order.id, orderNumber: order.number, status: order.status, total: Number(order.total) };
}

export async function listCustomerOrders(prisma: PrismaClient, customerId: string, page: number, limit: number) {
  const where = { customerId, quoteId: { not: null } };
  const [orders, total] = await prisma.$transaction([
    prisma.order.findMany({
      where, select: summary, orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      skip: (page - 1) * limit, take: limit,
    }),
    prisma.order.count({ where }),
  ], { isolationLevel: "RepeatableRead" });
  return { items: orders.map(summaryResponse), page, limit, total };
}

export async function readOrderReceipt(prisma: PrismaClient, id: string, ownership: Prisma.OrderWhereInput[]) {
  const order = await prisma.order.findFirst({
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
  if (!order) return null;
  return {
    legacyGuest: !order.scopedGuestReceipt && order.guestHash !== null,
    receipt: {
      ...summaryResponse(order),
      lines: order.lines.map(({ unitPrice, ...line }) => ({ ...line, unitPrice: Number(unitPrice) })),
      events: order.events,
      tracking: order.shipments[0]?.tracking ?? null,
    },
  };
}
