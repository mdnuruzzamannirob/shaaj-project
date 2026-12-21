import type { Prisma, PrismaClient } from "../../generated/prisma/client.ts";

export function findOwnedReviewLine(database: Prisma.TransactionClient, lineId: string, customerId: string) {
  return database.orderLine.findFirst({
    where: { id: lineId, order: { customerId, customer: { user: { status: "ACTIVE", verifiedAt: { not: null } } } } },
    select: {
      id: true, orderId: true, quantity: true, review: { select: { id: true } },
      shipmentLines: { where: { shipment: { status: "delivered", exchanges: { none: {} } } },
        select: { quantity: true, shipment: { select: { deliveredAt: true } } } },
      order: { select: {
        status: true,
        _count: { select: { shipments: { where: { status: "delivered", exchanges: { none: {} } } } } },
        events: { where: { status: "delivered" }, orderBy: { createdAt: "asc" }, take: 1, select: { createdAt: true } },
      } },
    },
  });
}

export function findOwnedReview(database: Prisma.TransactionClient, id: string, customerId: string) {
  return database.review.findFirst({ where: { id, customerId }, select: { id: true, lineId: true } });
}

export function createReview(database: Prisma.TransactionClient, data: { lineId: string; customerId: string; stars: number; body: string }) {
  return database.review.create({ data: { ...data, status: "pending" }, select: { id: true } });
}

export function reviseReview(database: Prisma.TransactionClient, id: string, data: { stars: number; body: string }) {
  return database.review.update({ where: { id }, data: { ...data, status: "pending", revision: { increment: 1 } }, select: { id: true } });
}

export async function listOwnReviews(prisma: PrismaClient, customerId: string, page: number, limit: number) {
  const where = { customerId };
  const [items, total] = await prisma.$transaction([
    prisma.review.findMany({ where, select: { id: true, lineId: true, stars: true, body: true, status: true, updatedAt: true },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (page - 1) * limit, take: limit }),
    prisma.review.count({ where }),
  ], { isolationLevel: "RepeatableRead" });
  return { items, total, page, limit };
}
