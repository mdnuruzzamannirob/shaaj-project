import type { Prisma } from "../../../generated/prisma/client.ts";

export function lockRiskRuleSet(database: Prisma.TransactionClient, write = false) {
  return write ? database.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(102717, 79)`
    : database.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock_shared(102717, 79)`;
}
export function findRiskRule(database: Prisma.TransactionClient, id: string) {
  return database.riskRule.findUnique({ where: { id } });
}
export function activeRiskRules(database: Prisma.TransactionClient) {
  return database.riskRule.findMany({ where: { active: true }, orderBy: [{ name: "asc" }, { version: "asc" }] });
}
export function latestRiskVersion(database: Prisma.TransactionClient, name: string) {
  return database.riskRule.findFirst({ where: { name }, orderBy: { version: "desc" }, select: { version: true } });
}
export function retireRiskVersions(database: Prisma.TransactionClient, name: string) {
  return database.riskRule.updateMany({ where: { name, active: true }, data: { active: false } });
}
export function insertRiskRule(database: Prisma.TransactionClient,
  data: { name: string; version: number; conditions: Prisma.InputJsonValue; active: boolean }) {
  return database.riskRule.create({ data, select: { id: true, version: true } });
}
export function setRiskRuleActive(database: Prisma.TransactionClient, id: string, active: boolean) {
  return database.riskRule.update({ where: { id }, data: { active }, select: { id: true, active: true } });
}
export async function listRiskRules(database: Prisma.TransactionClient, query: { q: string; active?: boolean; page: number; limit: number }) {
  const where: Prisma.RiskRuleWhereInput = { active: query.active, name: { contains: query.q, mode: "insensitive" } };
  const [items, total] = await Promise.all([
    database.riskRule.findMany({ where, orderBy: [{ name: "asc" }, { version: "desc" }], skip: (query.page - 1) * query.limit, take: query.limit }),
    database.riskRule.count({ where }),
  ]);
  return { items, total, page: query.page, limit: query.limit };
}
export function riskRuleActor(database: Prisma.TransactionClient, actor: { userId: string; sessionId: string }) {
  return database.session.findFirst({ where: { id: actor.sessionId, userId: actor.userId, revokedAt: null, expiresAt: { gt: new Date() },
    user: { kind: "STAFF", status: "ACTIVE", roles: { some: { role: { permissions: { some: {
      permission: { code: "fraud-prevention.rules.update" },
    } } } } } } }, select: { id: true } });
}
export function riskRuleRetry(database: Prisma.TransactionClient, scope: string, key: string) {
  return database.idempotency.findUnique({ where: { scope_key: { scope, key } } });
}
export function saveRiskRuleRetry(database: Prisma.TransactionClient,
  data: { scope: string; key: string; requestHash: string; result: Prisma.InputJsonValue; expiresAt: Date }) {
  return database.idempotency.upsert({ where: { scope_key: { scope: data.scope, key: data.key } }, create: data, update: data });
}
