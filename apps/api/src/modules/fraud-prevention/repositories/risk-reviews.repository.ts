import type { Prisma } from "../../../generated/prisma/client.ts";

export function verifiedRiskCustomer(database: Prisma.TransactionClient, id: string) {
  return database.customer.findFirst({ where: { id, user: { status: "ACTIVE", verifiedAt: { not: null } } }, select: { id: true } });
}
export function countCodReturns(database: Prisma.TransactionClient, customerId: string, from: Date, until: Date) {
  return database.order.count({ where: { customerId, paymentMethod: "cod",
    events: { some: { status: "rto", createdAt: { gte: from, lte: until } } } } });
}
export async function insertRiskAssessment(database: Prisma.TransactionClient, orderId: string, status: string,
  hits: Prisma.InputJsonValue, reason: string) {
  await database.riskReview.create({ data: { orderId, status, hits, reason } });
  await database.order.update({ where: { id: orderId }, data: { riskStatus: status } });
}

const reviewFields = {
  id: true, orderId: true, status: true, hits: true, reason: true, createdAt: true,
  order: { select: { riskStatus: true, status: true, riskReviews: {
    where: { reviewerId: { not: null } }, orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { id: true, status: true, reason: true, reviewerId: true, reviewedAt: true },
  } } },
} satisfies Prisma.RiskReviewSelect;

export function findRiskAssessment(database: Prisma.TransactionClient, id: string) {
  return database.riskReview.findFirst({ where: { id, reviewerId: null }, select: reviewFields });
}
export async function listRiskAssessments(database: Prisma.TransactionClient,
  query: { status?: string; from?: string; to?: string; page: number; limit: number }) {
  const where: Prisma.RiskReviewWhereInput = {
    reviewerId: null,
    order: { riskStatus: query.status ? query.status : { in: ["pending", "flagged"] },
      ...(query.status ? {} : { status: { in: ["awaiting_payment", "confirmed", "packed"] } }) },
    createdAt: { gte: query.from ? new Date(query.from) : undefined, lte: query.to ? new Date(query.to) : undefined },
  };
  const [items, total] = await Promise.all([
    database.riskReview.findMany({ where, select: reviewFields, orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      skip: (query.page - 1) * query.limit, take: query.limit }),
    database.riskReview.count({ where }),
  ]);
  return { items, total, page: query.page, limit: query.limit };
}
export function findRiskDecisionActor(database: Prisma.TransactionClient, actor: { userId: string; sessionId: string }) {
  return database.session.findFirst({ where: { id: actor.sessionId, userId: actor.userId, revokedAt: null, expiresAt: { gt: new Date() },
    user: { kind: "STAFF", status: "ACTIVE", roles: { some: { role: { permissions: { some: {
      permission: { code: "fraud-prevention.decide" },
    } } } } } } }, select: { id: true } });
}
export async function appendRiskDecision(database: Prisma.TransactionClient,
  data: { orderId: string; status: string; hits: Prisma.InputJsonValue; reason: string; reviewerId: string; reviewedAt: Date }) {
  await database.riskReview.create({ data });
  await database.order.update({ where: { id: data.orderId }, data: { riskStatus: data.status } });
}
