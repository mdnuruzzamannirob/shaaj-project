import type { Prisma } from "../../../generated/prisma/client.ts";
import { evaluateOrderRisk } from "../policies/order-risk.policy.ts";
import { activeRiskRules, lockRiskRuleSet } from "../repositories/risk-rules.repository.ts";
import { countCodReturns, insertRiskAssessment, verifiedRiskCustomer } from "../repositories/risk-reviews.repository.ts";
import { riskConditions } from "../schemas/update-risk-rule.schema.ts";

export async function assessOrderRisk(transaction: Prisma.TransactionClient,
  order: { id: string; customerId?: string | null; paymentMethod: string; total: bigint; units: number }, at = new Date()) {
  await lockRiskRuleSet(transaction);
  const rules = await activeRiskRules(transaction);
  const hasVerifiedAccount = Boolean(order.customerId && await verifiedRiskCustomer(transaction, order.customerId));
  const evidence: Prisma.InputJsonObject[] = [];
  let flagged = false;
  let needsReview = rules.length === 0;
  for (const rule of rules) {
    const parsed = riskConditions.safeParse(rule.conditions);
    if (!parsed.success) {
      needsReview = true;
      evidence.push({ ruleId: rule.id, name: rule.name, version: rule.version, invalid: true });
      continue;
    }
    const conditions = parsed.data;
    const windowDays = conditions.windowDays ?? 90;
    const failedDeliveries = conditions.maxFailedDeliveries !== undefined && hasVerifiedAccount && order.paymentMethod === "cod"
      ? await countCodReturns(transaction, order.customerId!, new Date(at.getTime() - windowDays * 86_400_000), at) : 0;
    const signals = { paymentMethod: order.paymentMethod, total: order.total, units: order.units, failedDeliveries, hasVerifiedAccount };
    const result = evaluateOrderRisk(conditions, signals);
    flagged ||= result.hits.length > 0;
    needsReview ||= result.needsReview;
    evidence.push({ ruleId: rule.id, name: rule.name, version: rule.version, conditions,
      signals: { ...signals, total: order.total.toString(), windowDays }, ...result });
  }
  const status = flagged ? "flagged" : needsReview ? "pending" : "cleared";
  await insertRiskAssessment(transaction, order.id, status, { assessedAt: at.toISOString(), rules: evidence },
    flagged ? "Configured operational threshold reached" : needsReview ? "Manual review required" : "No configured threshold reached");
  return status;
}
