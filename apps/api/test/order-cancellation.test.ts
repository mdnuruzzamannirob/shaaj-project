import assert from "node:assert/strict";
import { test } from "node:test";
import { canCancelCodOrder } from "../src/modules/orders/policies/order-cancellation.policy.ts";

test("COD cancellation rejects a mixed or disputed payment", () => {
  const order = { status: "confirmed", paymentMethod: "cod", shipments: [], payments: [{ provider: "cod", status: "pending" }] };
  assert.equal(canCancelCodOrder(order), true);
  assert.equal(canCancelCodOrder({ ...order, payments: [...order.payments, { provider: "bkash", status: "pending" }] }), false);
  assert.equal(canCancelCodOrder({ ...order, payments: [{ provider: "cod", status: "review" }] }), false);
});
