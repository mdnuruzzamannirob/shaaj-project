import assert from "node:assert/strict";
import { test } from "node:test";
import { evaluateOrderRisk } from "../src/modules/fraud-prevention/policies/order-risk.policy.ts";
import { riskConditions } from "../src/modules/fraud-prevention/schemas/update-risk-rule.schema.ts";

const signals = { paymentMethod: "cod", total: 1000n, units: 2, failedDeliveries: 2, hasVerifiedAccount: true };
test("COD return threshold includes its boundary and never associates guest history", () => {
  assert.deepEqual(evaluateOrderRisk({ maxFailedDeliveries: 2 }, signals), { hits: ["repeated_cod_return"], needsReview: false });
  assert.deepEqual(evaluateOrderRisk({ maxFailedDeliveries: 3 }, signals), { hits: [], needsReview: false });
  assert.deepEqual(evaluateOrderRisk({ maxFailedDeliveries: 2 }, { ...signals, hasVerifiedAccount: false }), { hits: [], needsReview: true });
  assert.deepEqual(evaluateOrderRisk({ maxFailedDeliveries: 2 }, { ...signals, paymentMethod: "bkash" }), { hits: [], needsReview: false });
});
test("amount and unit limits are exact, method-scoped and combine deterministically", () => {
  assert.deepEqual(evaluateOrderRisk({ maxTotalPaisa: "1000", maxUnits: 2 }, signals), { hits: [], needsReview: false });
  assert.deepEqual(evaluateOrderRisk({ maxTotalPaisa: "999", maxUnits: 1 }, signals), { hits: ["order_total", "order_units"], needsReview: false });
  assert.deepEqual(evaluateOrderRisk({ maxTotalPaisa: "999", paymentMethod: "sslcommerz" }, signals), { hits: [], needsReview: false });
  assert.deepEqual(evaluateOrderRisk({ maxTotalPaisa: "9007199254740992" }, { ...signals, total: 9007199254740993n }),
    { hits: ["order_total"], needsReview: false });
});
test("risk conditions whitelist bounded operational fields", () => {
  for (const value of [{}, { maxFailedDeliveries: 0 }, { maxUnits: 1001 }, { windowDays: 90 },
    { maxUnits: 1, windowDays: 366 }, { maxUnits: 1, religion: "anything" }, { maxTotalPaisa: "0" }]) {
    assert.equal(riskConditions.safeParse(value).success, false);
  }
  assert.equal(riskConditions.safeParse({ maxFailedDeliveries: 2, windowDays: 90 }).success, true);
});
