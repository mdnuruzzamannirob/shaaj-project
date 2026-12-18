import assert from "node:assert/strict";
import { test } from "node:test";
import { calculateCampaignQuote } from "../src/modules/pricing/quote-totals.service.ts";

const startsAt = new Date("2027-01-01T00:00:00Z");
const endsAt = new Date("2027-02-01T00:00:00Z");
const campaign = { startsAt, endsAt, rateBp: 500, minimumSubtotal: 100_000n };

test("campaign discount is applied before tax and shipping is added once", () => {
  const result = calculateCampaignQuote({
    lines: [{ id: "one", amount: 50_000n }, { id: "two", amount: 50_000n }],
    campaign,
    at: startsAt,
    taxRateBp: 211,
    rounding: "down",
    shipping: 6_000n,
  });

  assert.deepEqual(result, {
    subtotal: 100_000n, discounts: 5_000n, tax: 2_004n, shipping: 6_000n, total: 103_004n,
    lines: [
      { id: "one", subtotal: 50_000n, discount: 2_500n, tax: 1_002n },
      { id: "two", subtotal: 50_000n, discount: 2_500n, tax: 1_002n },
    ],
  });
});

test("campaigns expire without changing the base price and respect minimum subtotal", () => {
  const base = {
    lines: [{ id: "one", amount: 99_999n }], campaign, at: startsAt,
    taxRateBp: 0, rounding: "down" as const, shipping: 0n,
  };
  assert.equal(calculateCampaignQuote(base).discounts, 0n);
  assert.equal(calculateCampaignQuote({ ...base, at: endsAt, lines: [{ id: "one", amount: 100_000n }] }).discounts, 0n);
});

test("explicit rounding and stable line IDs determine fractional paisa", () => {
  const base = {
    lines: [{ id: "b", amount: 1n }, { id: "a", amount: 1n }],
    at: startsAt,
    shipping: 0n,
    taxRateBp: 2_500,
  };
  assert.equal(calculateCampaignQuote({ ...base, rounding: "down" }).tax, 0n);
  const rounded = calculateCampaignQuote({ ...base, rounding: "half-up" });
  assert.equal(rounded.tax, 1n);
  assert.deepEqual(rounded.lines.map(({ id, tax }) => [id, tax]), [["b", 0n], ["a", 1n]]);
  assert.equal(calculateCampaignQuote({ ...base, lines: [...base.lines].reverse(), rounding: "half-up" })
    .lines.find(({ id }) => id === "a")?.tax, 1n);
});
