import { Prisma } from "../../../generated/prisma/client.ts";
import type { CodStatementFilter } from "../schemas/filter-cod-settlements.schema.ts";

export async function lockCodStatementRetry(database: Prisma.TransactionClient, scope: string, key: string) {
  await database.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${JSON.stringify([scope, key])}, 0))`;
}

export function insertCodStatement(database: Prisma.TransactionClient, data: Prisma.CodBatchCreateInput) {
  return database.codBatch.create({ data, select: { id: true, status: true } });
}

export async function listCodStatements(database: Prisma.TransactionClient, query: CodStatementFilter) {
  const { carrier, status, from, to, page, limit } = query;
  const where = {
    carrier, status,
    statementDate: { gte: from ? new Date(from) : undefined, lte: to ? new Date(to) : undefined },
  };
  const [items, total] = await Promise.all([
    database.codBatch.findMany({ where, orderBy: [{ statementDate: "desc" }, { id: "asc" }], skip: (page - 1) * limit, take: limit }),
    database.codBatch.count({ where }),
  ]);
  return { items, total, page, limit };
}

export function findCodStatement(database: Prisma.TransactionClient, id: string) {
  return database.codBatch.findUnique({
    where: { id },
    include: { lines: { orderBy: { tracking: "asc" } } },
  });
}

export async function lockCodStatement(database: Prisma.TransactionClient, id: string) {
  await database.$queryRaw`SELECT id FROM cod_batches WHERE id = ${id}::uuid FOR UPDATE`;
}

export function findCodShipmentOrders(database: Prisma.TransactionClient, carrier: string, tracking: string[]) {
  return database.shipment.findMany({
    where: { carrier, tracking: { in: tracking } }, select: { orderId: true },
  });
}

export function lockCodShipmentOrders(database: Prisma.TransactionClient, ids: string[]) {
  return database.$queryRaw`SELECT id FROM orders WHERE id IN (${Prisma.join(ids.map((id) => Prisma.sql`${id}::uuid`))}) ORDER BY id FOR UPDATE`;
}

export function readCodMatchCandidates(database: Prisma.TransactionClient, carrier: string, tracking: string[]) {
  return database.shipment.findMany({
    where: { carrier, tracking: { in: tracking } },
    select: {
      id: true, orderId: true, tracking: true, status: true, deliveredAt: true,
      exchanges: { take: 1, select: { id: true } },
      order: {
        select: {
          status: true, paymentMethod: true, total: true,
          payments: {
            where: { provider: "cod" }, take: 2,
            select: {
              id: true, currency: true, amount: true, status: true, collectedAt: true,
              codBatchLine: { select: { id: true } },
            },
          },
        },
      },
    },
  });
}

export function markCodLineUnmatched(database: Prisma.TransactionClient, id: string, matchReason: string) {
  return database.codBatchLine.update({ where: { id }, data: { matchReason } });
}

export async function matchCodLine(database: Prisma.TransactionClient, id: string,
  data: { shipmentId: string; paymentId: string; collectedAt: Date; recordCollection: boolean }) {
  await database.codBatchLine.update({
    where: { id },
    data: { shipmentId: data.shipmentId, paymentId: data.paymentId, status: "matched", matchReason: null, matchedAt: new Date() },
  });
  if (data.recordCollection) {
    await database.payment.update({
      where: { id: data.paymentId }, data: { status: "paid", collectedAt: data.collectedAt },
    });
  }
}

export function saveCodBatchOutcome(database: Prisma.TransactionClient, id: string,
  data: Pick<Prisma.CodBatchUpdateInput, "status" | "lastReconciledAt" | "nextReconcileAt" | "scheduledAttempts">) {
  return database.codBatch.update({ where: { id }, data, select: { id: true, status: true } });
}

export async function claimDueCodStatement(database: Prisma.TransactionClient, now: Date, maxAttempts: number) {
  const [batch] = await database.$queryRaw<{ id: string }[]>`
    SELECT id FROM cod_batches
    WHERE status IN ('pending', 'partial') AND next_reconcile_at <= ${now}
      AND scheduled_attempts < ${maxAttempts}
      AND statement_date <= date_trunc('day', ${now}::timestamptz AT TIME ZONE 'Asia/Dhaka') AT TIME ZONE 'UTC'
    ORDER BY next_reconcile_at, id
    FOR UPDATE SKIP LOCKED
    LIMIT 1
  `;
  return batch?.id;
}
