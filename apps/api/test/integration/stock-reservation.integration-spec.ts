import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { afterAll, expect, test } from "vitest";
import { createPrismaClient } from "../../src/infrastructure/database/prisma.service.ts";
import { expireDueStockHolds } from "../../src/modules/inventory/processors/stock-expiry.processor.ts";
import { readStockHoldSeconds, reserveOrderStock } from "../../src/modules/inventory/services/stock-reservation.service.ts";

const databaseUrl = process.env.TEST_DATABASE_URL;
if (!databaseUrl || new URL(databaseUrl).pathname !== "/shaaj_test") {
  throw new Error("Stock reservation tests require the isolated shaaj_test database");
}
const prisma = createPrismaClient(databaseUrl);
const duration = readStockHoldSeconds("60");

afterAll(() => prisma.$disconnect());

async function stockFixture(counts: number[]) {
  const token = randomUUID();
  const product = await prisma.product.create({
    data: {
      slug: `holds-${token}`, names: { en: "Hold fixture" }, descriptions: {}, details: {},
      variants: { create: { sku: `HOLD-${token.toUpperCase()}`, options: { size: "M" } } },
    },
    select: { variants: { select: { id: true } } },
  });
  const variantId = product.variants[0].id;
  const balances = await Promise.all(counts.map(async (onHand, index) => {
    const warehouse = await prisma.warehouse.create({
      data: { code: `HOLD-${token}-${index}`, name: "Fixture warehouse", active: true },
    });
    return prisma.stock.create({
      data: { warehouseId: warehouse.id, variantId, onHand },
      select: { id: true, warehouseId: true },
    });
  }));
  return { variantId, balances, warehouseIds: balances.map(({ warehouseId }) => warehouseId) };
}

async function pendingOrder(variantId: string, quantity: number) {
  return prisma.order.create({
    data: { number: randomUUID(), status: "pending", lines: { create: { variantId, quantity } } },
    select: { id: true },
  });
}

test("stock holds allocate across eligible warehouses and release once at expiry", async () => {
  const { variantId, balances, warehouseIds } = await stockFixture([2, 1, 5]);
  const [first, second] = warehouseIds;
  const order = await pendingOrder(variantId, 3);
  const { expiresAt, allocations } = await prisma.$transaction((transaction) =>
    reserveOrderStock(transaction, order.id, [first, second], duration));
  expect(allocations).toEqual(expect.arrayContaining([
    expect.objectContaining({ stockId: balances[0].id, quantity: 2 }),
    expect.objectContaining({ stockId: balances[1].id, quantity: 1 }),
  ]));
  await expect(prisma.$transaction((transaction) =>
    reserveOrderStock(transaction, order.id, warehouseIds, duration))).rejects.toThrow("another stock hold");

  const insufficient = await pendingOrder(variantId, 4);
  await expect(prisma.$transaction((transaction) =>
    reserveOrderStock(transaction, insufficient.id, [first, second], duration))).rejects.toThrow("Insufficient");
  expect(await prisma.reservation.count({ where: { line: { orderId: insufficient.id } } })).toBe(0);
  expect(await expireDueStockHolds(prisma, new Date(expiresAt.getTime() - 1))).toBe(0);
  expect(await expireDueStockHolds(prisma, expiresAt)).toBe(1);
  expect(await expireDueStockHolds(prisma, expiresAt)).toBe(0);
  expect(await prisma.stock.findMany({ where: { id: { in: balances.map(({ id }) => id) } }, select: { reserved: true } }))
    .toEqual([{ reserved: 0 }, { reserved: 0 }, { reserved: 0 }]);
  expect(await prisma.reservation.count({ where: { line: { orderId: order.id }, status: "expired" } })).toBe(2);
  expect(await prisma.orderEvent.count({ where: { orderId: order.id, status: "expired" } })).toBe(1);
});

test("the worker process expires an unpaid hold and leaves a confirmed order alone", async () => {
  const { variantId, balances, warehouseIds } = await stockFixture([2]);
  const unpaid = await pendingOrder(variantId, 1);
  const paid = await pendingOrder(variantId, 1);
  for (const order of [unpaid, paid]) {
    await prisma.$transaction((transaction) => reserveOrderStock(transaction, order.id, warehouseIds, duration));
  }
  await prisma.order.update({
    where: { id: unpaid.id },
    data: { status: "awaiting_payment", expiresAt: new Date(Date.now() - 60_000),
      payments: { create: { provider: "bkash", amount: 100n, currency: "BDT", status: "pending" } } },
  });
  await prisma.order.update({
    where: { id: paid.id }, data: { status: "confirmed", expiresAt: new Date(Date.now() - 60_000) },
  });

  const worker = spawn(process.execPath, ["src/bootstrap/worker.setup.ts"], {
    env: { ...process.env, DATABASE_URL: databaseUrl, LOG_LEVEL: "silent" },
    stdio: "ignore",
  });
  const exit = once(worker, "exit");
  try {
    await expect.poll(async () => prisma.order.findUnique({
      where: { id: unpaid.id }, select: { status: true },
    }), { timeout: 7_000 }).toEqual({ status: "expired" });
    expect(await prisma.order.findUnique({ where: { id: paid.id }, select: { status: true } }))
      .toEqual({ status: "confirmed" });
    expect(await prisma.payment.findFirst({ where: { orderId: unpaid.id }, select: { status: true } }))
      .toEqual({ status: "void" });
    expect(await prisma.stock.findUnique({ where: { id: balances[0].id }, select: { onHand: true, reserved: true } }))
      .toEqual({ onHand: 2, reserved: 1 });
  } finally {
    worker.kill("SIGTERM");
    await exit;
  }
}, 10_000);

test("two order transactions competing for one unit commit exactly one order and hold", async () => {
  const { variantId, balances, warehouseIds } = await stockFixture([1]);
  const numbers = [randomUUID(), randomUUID()];
  const startRace = Promise.withResolvers<void>();
  let ready = 0;

  const attempts = await Promise.allSettled(numbers.map((number) => prisma.$transaction(async (transaction) => {
    const order = await transaction.order.create({
      data: { number, status: "pending", lines: { create: { variantId, quantity: 1 } } },
      select: { id: true },
    });
    ready += 1;
    if (ready === numbers.length) startRace.resolve();
    await startRace.promise;
    await reserveOrderStock(transaction, order.id, warehouseIds, duration);
    return order.id;
  }, { timeout: 8_000 })));

  const winners = attempts.flatMap((attempt) => attempt.status === "fulfilled" ? [attempt.value] : []);
  const failures = attempts.flatMap((attempt) => attempt.status === "rejected" ? [attempt.reason] : []);
  expect(winners).toHaveLength(1);
  expect(failures).toEqual([expect.objectContaining({ message: "Insufficient available stock" })]);

  expect(await prisma.order.findMany({
    where: { number: { in: numbers } }, select: { id: true },
  })).toEqual([{ id: winners[0] }]);
  expect(await prisma.reservation.findMany({
    where: { stockId: balances[0].id }, select: { quantity: true, status: true, line: { select: { orderId: true } } },
  })).toEqual([{ quantity: 1, status: "active", line: { orderId: winners[0] } }]);
  expect(await prisma.stock.findUnique({
    where: { id: balances[0].id }, select: { onHand: true, reserved: true },
  })).toEqual({ onHand: 1, reserved: 1 });
}, 10_000);
