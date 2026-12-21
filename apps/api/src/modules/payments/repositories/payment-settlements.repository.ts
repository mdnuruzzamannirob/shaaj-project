import type { Prisma } from "../../../generated/prisma/client.ts";

export function findReconciliationSession(database: Prisma.TransactionClient, actor: { userId: string; sessionId: string }) {
  return database.session.findFirst({
    where: { id: actor.sessionId, userId: actor.userId, revokedAt: null, expiresAt: { gt: new Date() },
      user: { kind: "STAFF", status: "ACTIVE", roles: { some: {
        role: { permissions: { some: { permission: { code: "payments.reconcile" } } } },
      } } } }, select: { id: true },
  });
}

export function readSettlementPayment(database: Prisma.TransactionClient, id: string) {
  return database.payment.findUnique({ where: { id },
    select: { id: true, orderId: true, provider: true, status: true, amount: true, currency: true,
      verifiedAt: true, reviewReason: true, transactionReference: true, settlement: true },
  });
}

export function insertSettlement(database: Prisma.TransactionClient, paymentId: string,
  data: { reference: string; gross: bigint; fee: bigint; net: bigint; settledAt: Date }) {
  return database.settlement.create({ data: { paymentId, ...data }, select: { id: true } });
}

export function markPaymentCollected(database: Prisma.TransactionClient, id: string, collectedAt: Date) {
  return database.payment.update({ where: { id }, data: { collectedAt } });
}

export function findSettlementRetry(database: Prisma.TransactionClient, scope: string, key: string) {
  return database.idempotency.findUnique({ where: { scope_key: { scope, key } } });
}

export function saveSettlementRetry(database: Prisma.TransactionClient,
  data: { scope: string; key: string; requestHash: string; result: Prisma.InputJsonObject; expiresAt: Date }) {
  return database.idempotency.upsert({ where: { scope_key: { scope: data.scope, key: data.key } }, create: data, update: data });
}

export async function listOnlineSettlements(database: Prisma.TransactionClient,
  query: { from?: string; to?: string; page: number; limit: number }) {
  const where: Prisma.SettlementWhereInput = {
    settledAt: { gte: query.from ? new Date(query.from) : undefined, lte: query.to ? new Date(query.to) : undefined },
  };
  const [items, total] = await Promise.all([
    database.settlement.findMany({ where,
      select: { id: true, paymentId: true, reference: true, gross: true, fee: true, net: true, settledAt: true },
      orderBy: [{ settledAt: "desc" }, { id: "asc" }], skip: (query.page - 1) * query.limit, take: query.limit }),
    database.settlement.count({ where }),
  ]);
  return { items, total, page: query.page, limit: query.limit };
}
