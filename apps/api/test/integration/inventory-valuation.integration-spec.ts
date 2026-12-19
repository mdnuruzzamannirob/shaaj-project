import { afterAll, expect, test } from "vitest";
import type { PrismaClient } from "../../src/generated/prisma/client.ts";
import { createPrismaClient } from "../../src/infrastructure/database/prisma.service.ts";
import { inventoryValuation } from "../../src/modules/finance/services/inventory-valuation.service.ts";

const databaseUrl = process.env.TEST_DATABASE_URL;
if (!databaseUrl || new URL(databaseUrl).pathname !== "/shaaj_test") {
  throw new Error("Inventory valuation tests require the isolated shaaj_test database");
}
const prisma = createPrismaClient(databaseUrl);
afterAll(() => prisma.$disconnect());

test("values lot conditions and only outstanding shipment costs by warehouse", async () => {
  await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(`CREATE TEMP TABLE warehouses (id text) ON COMMIT DROP`);
    await tx.$executeRawUnsafe(`CREATE TEMP TABLE stock (id text, warehouse_id text) ON COMMIT DROP`);
    await tx.$executeRawUnsafe(`CREATE TEMP TABLE stock_lots (id text, stock_id text, sellable_qty integer, quarantine_qty integer, damaged_qty integer, unit_cost bigint) ON COMMIT DROP`);
    await tx.$executeRawUnsafe(`CREATE TEMP TABLE shipments (id text, status text) ON COMMIT DROP`);
    await tx.$executeRawUnsafe(`CREATE TEMP TABLE cost_issues (lot_id text, shipment_id text, quantity integer, unit_cost bigint) ON COMMIT DROP`);
    await tx.$executeRawUnsafe(`INSERT INTO warehouses VALUES ('a'), ('b')`);
    await tx.$executeRawUnsafe(`INSERT INTO stock VALUES ('s1', 'a'), ('s2', 'b')`);
    await tx.$executeRawUnsafe(`INSERT INTO stock_lots VALUES ('l1', 's1', 2, 1, 1, 100), ('l2', 's2', 3, 0, 0, 200)`);
    await tx.$executeRawUnsafe(`INSERT INTO shipments VALUES ('transit', 'dispatched'), ('rto', 'rto'), ('delivered', 'delivered'), ('returned', 'returned'), ('lost', 'lost')`);
    await tx.$executeRawUnsafe(`INSERT INTO cost_issues VALUES ('l1', 'transit', 1, 100), ('l2', 'rto', 1, 200), ('l1', 'delivered', 1, 100), ('l1', 'returned', 1, 100), ('l1', 'lost', 1, 100)`);
    const result = await inventoryValuation(tx as unknown as PrismaClient);
    expect(result).toMatchObject({ sellable: 800, quarantine: 100, damaged: 100, inTransit: 300, total: 1300 });
    expect(result.warehouses).toEqual([
      { warehouseId: "a", sellable: 200, quarantine: 100, damaged: 100, inTransit: 100, total: 500 },
      { warehouseId: "b", sellable: 600, quarantine: 0, damaged: 0, inTransit: 200, total: 800 },
    ]);
  });
});
