import assert from "node:assert/strict";
import { test } from "node:test";
import type { PrismaClient } from "../src/generated/prisma/client.ts";
import { inventoryValuation } from "../src/modules/finance/services/inventory-valuation.service.ts";

test("valuation sums each warehouse and preserves exact integer amounts", async () => {
  const asOf = new Date("2027-01-02T12:00:00Z");
  const prisma = { $queryRaw: async () => [
    { warehouseId: "a", sellable: "100", quarantine: "20", damaged: "5", inTransit: "30", asOf },
    { warehouseId: "b", sellable: "200", quarantine: "0", damaged: "10", inTransit: "0", asOf },
  ] } as unknown as PrismaClient;
  const result = await inventoryValuation(prisma);
  assert.deepEqual(result, {
    sellable: 300, quarantine: 20, damaged: 15, inTransit: 30, total: 365, asOf,
    warehouses: [
      { warehouseId: "a", sellable: 100, quarantine: 20, damaged: 5, inTransit: 30, total: 155 },
      { warehouseId: "b", sellable: 200, quarantine: 0, damaged: 10, inTransit: 0, total: 210 },
    ],
  });
});

test("valuation rejects amounts that cannot be represented exactly in JSON", async () => {
  const prisma = { $queryRaw: async () => [
    { warehouseId: "a", sellable: "9007199254740992", quarantine: "0", damaged: "0", inTransit: "0", asOf: new Date() },
  ] } as unknown as PrismaClient;
  await assert.rejects(inventoryValuation(prisma), RangeError);
});
