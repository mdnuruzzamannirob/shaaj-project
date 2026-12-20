import type { Prisma, PrismaClient } from "../../../generated/prisma/client.ts";
import { findOwnedOrderReceipt, listOrderHistoryRecords, summary } from "../repositories/order-history.repository.ts";

function summaryResponse(order: Prisma.OrderGetPayload<{ select: typeof summary }>) {
  return { id: order.id, orderNumber: order.number, status: order.status, total: Number(order.total) };
}

export async function listCustomerOrders(prisma: PrismaClient, customerId: string, page: number, limit: number) {
  const [orders, total] = await listOrderHistoryRecords(prisma, customerId, page, limit);
  return { items: orders.map(summaryResponse), page, limit, total };
}

export async function readOrderReceipt(prisma: PrismaClient, id: string, ownership: Prisma.OrderWhereInput[]) {
  const order = await findOwnedOrderReceipt(prisma, id, ownership);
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
