import assert from "node:assert/strict";
import { test } from "node:test";
import { effectivePrice } from "../src/modules/pricing/price-calculator.service.ts";

test("sale starts inclusively and ends exclusively", () => {
  const startsAt = new Date("2027-01-01T00:00:00Z");
  const endsAt = new Date("2027-01-02T00:00:00Z");
  const price = { regular: 100n, sale: 80n, startsAt, endsAt };
  assert.equal(effectivePrice(price, new Date(startsAt.getTime() - 1)), 100n);
  assert.equal(effectivePrice(price, startsAt), 80n);
  assert.equal(effectivePrice(price, new Date(endsAt.getTime() - 1)), 80n);
  assert.equal(effectivePrice(price, endsAt), 100n);
});
