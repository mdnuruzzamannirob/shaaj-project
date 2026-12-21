import { createHash } from "node:crypto";
import type { z } from "zod";
import type { Prisma, PrismaClient } from "../../../generated/prisma/client.ts";
import { recordStaffMutation } from "../../audit/audit.service.ts";
import {
  findRiskRule, insertRiskRule, latestRiskVersion, lockRiskRuleSet, retireRiskVersions,
  riskRuleActor, riskRuleRetry, saveRiskRuleRetry, setRiskRuleActive,
} from "../repositories/risk-rules.repository.ts";
import type { createRiskRuleInput } from "../schemas/update-risk-rule.schema.ts";

export class RiskRuleError extends Error {
  readonly status: 403 | 404 | 409;
  constructor(status: 403 | 404 | 409) { super("Risk rule rejected"); this.status = status; }
}

async function writeRule(prisma: PrismaClient, actor: { userId: string; sessionId: string }, key: string,
  operation: string, data: object, mutate: (tx: Prisma.TransactionClient) => Promise<{ id: string }>) {
  const scope = `risk-rule:${actor.userId}:${operation}`;
  const requestHash = createHash("sha256").update(JSON.stringify(data)).digest("hex");
  return prisma.$transaction(async (tx) => {
    await lockRiskRuleSet(tx, true);
    if (!await riskRuleActor(tx, actor)) throw new RiskRuleError(403);
    const prior = await riskRuleRetry(tx, scope, key);
    if (prior && prior.expiresAt > new Date()) {
      if (prior.requestHash !== requestHash) throw new RiskRuleError(409);
      return prior.result;
    }
    const result = await mutate(tx);
    await recordStaffMutation(tx, actor.userId, operation === "create" ? "risk-rule.create" : "risk-rule.activate", `risk-rules/${result.id}`);
    await saveRiskRuleRetry(tx, { scope, key, requestHash, result, expiresAt: new Date(Date.now() + 86_400_000) });
    return result;
  });
}

export function createRiskRule(prisma: PrismaClient, actor: { userId: string; sessionId: string }, key: string,
  data: z.infer<typeof createRiskRuleInput>) {
  return writeRule(prisma, actor, key, "create", data, async (tx) => {
    const prior = await latestRiskVersion(tx, data.name);
    if (data.active) await retireRiskVersions(tx, data.name);
    return insertRiskRule(tx, { ...data, version: (prior?.version ?? 0) + 1 });
  });
}
export function activateRiskRule(prisma: PrismaClient, actor: { userId: string; sessionId: string }, key: string,
  id: string, active: boolean) {
  return writeRule(prisma, actor, key, `activate:${id}`, { active }, async (tx) => {
    const rule = await findRiskRule(tx, id);
    if (!rule) throw new RiskRuleError(404);
    if (active) await retireRiskVersions(tx, rule.name);
    return setRiskRuleActive(tx, id, active);
  });
}
