import type { Prisma } from "../../../generated/prisma/client.ts";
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
