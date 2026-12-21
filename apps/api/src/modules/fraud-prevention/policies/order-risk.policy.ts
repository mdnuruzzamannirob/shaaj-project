import type { z } from "zod";
import type { riskConditions } from "../schemas/update-risk-rule.schema.ts";

type Conditions = z.infer<typeof riskConditions>;
export function evaluateOrderRisk(conditions: Conditions,
  signals: { paymentMethod: string; total: bigint; units: number; failedDeliveries: number; hasVerifiedAccount: boolean }) {
  if (conditions.paymentMethod && conditions.paymentMethod !== signals.paymentMethod) return { hits: [], needsReview: false };
  const hits: string[] = [];
  if (conditions.maxTotalPaisa !== undefined && signals.total > BigInt(conditions.maxTotalPaisa)) hits.push("order_total");
  if (conditions.maxUnits !== undefined && signals.units > conditions.maxUnits) hits.push("order_units");
  // Only final COD returns count, never unpaid expiry, payment failure or a transient carrier retry.
  const repeatedCod = conditions.maxFailedDeliveries !== undefined && signals.paymentMethod === "cod";
  if (repeatedCod && signals.hasVerifiedAccount && signals.failedDeliveries >= conditions.maxFailedDeliveries!) hits.push("repeated_cod_return");
  return { hits, needsReview: repeatedCod && !signals.hasVerifiedAccount };
}
