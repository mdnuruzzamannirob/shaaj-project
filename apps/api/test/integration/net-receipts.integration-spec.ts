import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { expect, test } from "vitest";
import { createApp } from "../../src/app.ts";
import { createPrismaClient } from "../../src/infrastructure/database/prisma.service.ts";
import { createSession } from "../../src/modules/auth/services/session.service.ts";
import { signAccessToken } from "../../src/modules/auth/services/token.service.ts";

const url = process.env.TEST_DATABASE_URL;
if (!url || new URL(url).pathname !== "/shaaj_test") throw new Error("Use the isolated shaaj_test database");

test("staff sales report separates verified cash movement across Dhaka midnight", async () => {
  const prisma = createPrismaClient(url);
  const key = randomBytes(32);
  const origin = "https://reports.example.test";
  const server = createApp(prisma, undefined, { origins: new Map([[origin, "STAFF"]]), key, secureCookies: false }).listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1/admin/reports/sales`;
  async function staff(canRead: boolean) {
    const permission = await prisma.permission.upsert({ where: { code: "analytics.read" }, update: {},
      create: { code: "analytics.read", description: "Read analytics" } });
    const role = await prisma.role.create({ data: { name: randomUUID(),
      permissions: canRead ? { create: { permissionId: permission.id } } : undefined } });
    const user = await prisma.user.create({ data: { email: `${randomUUID()}@example.test`, kind: "STAFF", status: "ACTIVE",
      passwordHash: "unused", roles: { create: { roleId: role.id } } } });
    const { session } = await createSession(prisma, user.id);
    const token = await signAccessToken(key, user.id, session.id, "STAFF", new Date(Date.now() + 600_000));
    return (query: string) => fetch(`${base}?${query}`, { headers: { Origin: origin, Cookie: `shaaj_staff_access=${token}` } });
  }
  async function payment(provider: "bkash" | "cod", status: string, amount: bigint, date: string, evidence = true) {
    const order = await prisma.order.create({ data: { number: randomUUID(), status: "delivered", paymentMethod: provider, total: amount } });
    const when = new Date(date);
    return prisma.payment.create({ data: {
      orderId: order.id, provider, status, amount, currency: "BDT", reference: provider === "cod" ? order.id : null,
      collectedAt: provider === "cod" && evidence ? when : null,
      verifiedAt: provider === "bkash" && evidence ? when : null,
      transactionReference: provider === "bkash" && evidence ? randomUUID() : null,
    } });
  }
  async function refund(paymentId: string, status: string, amount: bigint, date: string) {
    return prisma.refund.create({ data: { paymentId, provider: "bkash", status, amount, merchandiseCredit: amount,
      shippingCredit: 0n, taxCredit: 0n, reference: randomUUID(), reason: "Report fixture", completedAt: new Date(date) } });
  }
  try {
    const allowed = await staff(true);
    const denied = await staff(false);
    const year = 2050 + (randomBytes(2).readUInt16LE() % 4000);
    const previous = `${year}-01-01`;
    const first = `${year}-01-02`;
    const second = `${year}-01-03`;
    const day = (date: string) => `from=${date}&to=${date}`;
    const paid = await payment("bkash", "partially_refunded", 90_000n, `${previous}T18:00:00.000Z`);
    await payment("bkash", "paid", 999_999n, `${previous}T17:59:59.999Z`);
    await payment("bkash", "review", 500_000n, `${previous}T21:00:00.000Z`);
    await payment("cod", "pending", 500_000n, `${previous}T21:00:00.000Z`, false);
    await payment("bkash", "paid", 500_000n, `${previous}T21:00:00.000Z`, false);
    await refund(paid.id, "refunded", 10_000n, `${first}T17:59:59.999Z`);
    await refund(paid.id, "processing", 50_000n, `${first}T17:59:59.999Z`);
    await refund(paid.id, "refunded", 25_000n, `${first}T18:00:00.000Z`);
    await payment("cod", "paid", 12_000n, `${first}T18:00:00.000Z`);

    expect((await denied(day(first))).status).toBe(403);
    expect((await allowed(`from=${second}&to=${first}`)).status).toBe(400);
    expect((await allowed("from=0000-01-01&to=0000-01-01")).status).toBe(400);
    expect((await allowed("from=2026-02-30&to=2026-03-01")).status).toBe(400);
    expect(await (await allowed(day(first))).json()).toEqual({
      orders: 1, grossReceipts: 90_000, refunds: 10_000, revenue: 80_000, series: [{ date: first, amount: 80_000 }],
    });
    expect(await (await allowed(day(second))).json()).toEqual({
      orders: 1, grossReceipts: 12_000, refunds: 25_000, revenue: -13_000, series: [{ date: second, amount: -13_000 }],
    });
    expect(await (await allowed(`from=${first}&to=${second}`)).json()).toEqual({
      orders: 2, grossReceipts: 102_000, refunds: 35_000, revenue: 67_000,
      series: [{ date: first, amount: 80_000 }, { date: second, amount: -13_000 }],
    });
    expect(await (await allowed(day(`${year}-01-04`))).json()).toEqual({ orders: 0, grossReceipts: 0, refunds: 0, revenue: 0, series: [] });

    await payment("cod", "paid", 9_007_199_254_740_993n, `${year}-01-05T00:00:00.000Z`);
    expect(await (await allowed(day(`${year}-01-05`))).json()).toMatchObject({
      grossReceipts: "9007199254740993", revenue: "9007199254740993",
      series: [{ date: `${year}-01-05`, amount: "9007199254740993" }],
    });
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    await prisma.$disconnect();
  }
});
