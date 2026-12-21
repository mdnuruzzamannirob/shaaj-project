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
