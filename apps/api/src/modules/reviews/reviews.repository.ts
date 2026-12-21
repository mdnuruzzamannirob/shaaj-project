import type { Prisma, PrismaClient } from "../../generated/prisma/client.ts";
import { publicProduct } from "../products/services/publication.service.ts";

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
  return database.review.update({ where: { id }, data: { ...data, status: "pending", revision: { increment: 1 }, moderatedAt: null, moderationReason: null }, select: { id: true } });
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

const moderatorFields = {
  id: true, lineId: true, stars: true, body: true, status: true, revision: true, moderatedAt: true, moderationReason: true,
  line: { select: { orderId: true, variant: { select: { productId: true } } } },
} satisfies Prisma.ReviewSelect;

export function findStaffReview(prisma: Prisma.TransactionClient, id: string) {
  return prisma.review.findUnique({ where: { id }, select: moderatorFields });
}

export async function listStaffReviews(prisma: PrismaClient, input: { status?: string; q: string; page: number; limit: number }) {
  const where: Prisma.ReviewWhereInput = {
    status: input.status, ...(input.q ? { body: { contains: input.q, mode: "insensitive" } } : {}),
  };
  const [items, total] = await prisma.$transaction([
    prisma.review.findMany({ where, select: moderatorFields, orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      skip: (input.page - 1) * input.limit, take: input.limit }),
    prisma.review.count({ where }),
  ], { isolationLevel: "RepeatableRead" });
  return { items, total, page: input.page, limit: input.limit };
}

export function setReviewModeration(tx: Prisma.TransactionClient, id: string, status: "approved" | "rejected", reason: string) {
  return tx.review.update({ where: { id }, data: { status, moderationReason: reason, moderatedAt: new Date() },
    select: { id: true, status: true } });
}

function approvedProductReviews(productId: string, at: Date): Prisma.ReviewWhereInput {
  return { status: "approved", line: { variant: { product: { id: productId, ...publicProduct(at) } } } };
}

export async function listPublicReviews(prisma: PrismaClient, productId: string, page: number, limit: number) {
  const where = approvedProductReviews(productId, new Date());
  const [items, total] = await prisma.$transaction([
    prisma.review.findMany({ where, select: { id: true, stars: true, body: true },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (page - 1) * limit, take: limit }),
    prisma.review.count({ where }),
  ], { isolationLevel: "RepeatableRead" });
  return { items, total, page, limit };
}

export async function averageApprovedRating(prisma: PrismaClient, productId: string, at: Date) {
  const result = await prisma.review.aggregate({ where: approvedProductReviews(productId, at), _avg: { stars: true } });
  return result._avg.stars;
}
