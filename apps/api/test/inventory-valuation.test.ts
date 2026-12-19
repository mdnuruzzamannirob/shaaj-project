import assert from "node:assert/strict";
import { test } from "node:test";
import type { PrismaClient } from "../src/generated/prisma/client.ts";
import { inventoryValuation } from "../src/modules/finance/services/inventory-valuation.service.ts";
import express from "express";
import { createFinanceRouter } from "../src/modules/finance/finance.routes.ts";
import type { SessionConfig } from "../src/modules/auth/session.routes.ts";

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

test("valuation rejects requests without a staff session", async () => {
  const app = express();
  const config: SessionConfig = { origins: new Map(), key: new Uint8Array(32), secureCookies: false };
  app.use(createFinanceRouter({} as PrismaClient, config));
  const server = app.listen(0, "127.0.0.1");
  try {
    await new Promise<void>((resolve) => server.once("listening", resolve));
    const address = server.address();
    assert.ok(address && typeof address !== "string");
    const response = await fetch(`http://127.0.0.1:${address.port}/inventory-valuation`);
    assert.equal(response.status, 403);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});
