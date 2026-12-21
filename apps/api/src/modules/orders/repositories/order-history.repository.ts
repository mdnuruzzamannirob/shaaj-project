import type { Prisma, PrismaClient } from "../../../generated/prisma/client.ts";
import { orderPaymentSummary } from "../../payments/repositories/payments.repository.ts";

const summary = { id: true, number: true, status: true, total: true } as const;

const receiptLines = {
  orderBy: { id: "asc" },
  select: { id: true, variantId: true, quantity: true, unitPrice: true },
} as const;

const timeline = {
  select: { status: true, createdAt: true },
  orderBy: [{ createdAt: "asc" }, { id: "asc" }],
} satisfies Prisma.Order$eventsArgs;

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
      lines: receiptLines,
      events: timeline,
      payments: orderPaymentSummary,
      shipments: {
        where: { tracking: { not: null }, exchanges: { none: {} } }, select: { tracking: true },
        orderBy: [{ createdAt: "desc" }, { id: "asc" }], take: 1,
      },
    },
  });
}

export function findStaffOrderDetail(prisma: PrismaClient, id: string) {
  return prisma.order.findFirst({
    where: { id, quoteId: { not: null } },
    select: { ...summary, address: true, lines: receiptLines, events: timeline, payments: orderPaymentSummary },
  });
}

export function findOrderInvoice(
  prisma: PrismaClient, id: string, eligibleStatuses: string[], access: "staff" | Prisma.OrderWhereInput[],
) {
  return prisma.order.findFirst({
    where: {
      id, quoteId: { not: null }, status: { in: eligibleStatuses },
      ...(access === "staff" ? {} : { OR: access }),
    },
    select: {
      number: true, guestHash: true, scopedGuestReceipt: true, address: true,
      subtotal: true, discount: true, tax: true, shipping: true, total: true,
      lines: { orderBy: receiptLines.orderBy, select: { variantId: true, quantity: true, unitPrice: true, name: true, sku: true } },
    },
  });
}
