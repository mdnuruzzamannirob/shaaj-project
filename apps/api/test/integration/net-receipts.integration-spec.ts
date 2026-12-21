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

test("staff reports use Dhaka dates for receipts, visits, products and buyers", async () => {
  const prisma = createPrismaClient(url);
  const key = randomBytes(32);
  const origin = "https://reports.example.test";
  const storefront = "https://store.example.test";
  const server = createApp(prisma, undefined, { origins: new Map([[origin, "STAFF"], [storefront, "CUSTOMER"]]), key, secureCookies: false }).listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1`;
  async function staff(canRead: boolean) {
    const permission = await prisma.permission.upsert({ where: { code: "analytics.read" }, update: {},
      create: { code: "analytics.read", description: "Read analytics" } });
    const role = await prisma.role.create({ data: { name: randomUUID(),
      permissions: canRead ? { create: { permissionId: permission.id } } : undefined } });
    const user = await prisma.user.create({ data: { email: `${randomUUID()}@example.test`, kind: "STAFF", status: "ACTIVE",
      passwordHash: "unused", roles: { create: { roleId: role.id } } } });
    const { session } = await createSession(prisma, user.id);
    const token = await signAccessToken(key, user.id, session.id, "STAFF", new Date(Date.now() + 600_000));
    return (query: string, kind = "sales") => fetch(`${base}/admin/reports/${kind}?${query}`, { headers: { Origin: origin, Cookie: `shaaj_staff_access=${token}` } });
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


    const visitKey = randomUUID();
    const submit = (key: string) => fetch(`${base}/visits`, {
      method: "POST", headers: { Origin: storefront, "Content-Type": "application/json" },
      body: JSON.stringify({ visitKey: key }),
    });
    expect((await submit("invalid")).status).toBe(400);
    expect((await fetch(`${base}/visits`, { method: "OPTIONS", headers: { Origin: storefront } }))
      .headers.get("access-control-allow-origin")).toBe(storefront);
    const repeats = await Promise.all([submit(visitKey), submit(visitKey.toUpperCase())]);
    expect(repeats.map(({ status }) => status)).toEqual([200, 200]);
    expect(await prisma.visit.count({ where: { visitKey } })).toBe(1);
    await prisma.visit.update({ where: { visitKey }, data: { createdAt: new Date(`${previous}T18:00:00.000Z`), orderId: paid.orderId } });
    await prisma.visit.create({ data: { visitKey: randomUUID(), createdAt: new Date(`${first}T17:59:59.999Z`) } });
    await prisma.visit.create({ data: { visitKey: randomUUID(), createdAt: new Date(`${first}T18:00:00.000Z`) } });
    expect((await denied(day(first), "conversion")).status).toBe(403);
    expect((await denied(day(first), "products")).status).toBe(403);
    expect(await (await allowed(day(first), "conversion")).json()).toEqual({
      visits: 2, convertedVisits: 1, conversionRate: 0.5,
      series: [{ date: first, visits: 2, convertedVisits: 1, conversionRate: 0.5 }],
    });
    expect(await (await allowed(day(second), "conversion")).json()).toMatchObject({ visits: 1, convertedVisits: 0, conversionRate: 0 });
    expect(await (await allowed(day(`${year}-01-04`), "conversion")).json()).toEqual({
      visits: 0, convertedVisits: 0, conversionRate: null, series: [],
    });

    const product = await prisma.product.create({
      data: { slug: randomUUID(), names: {}, descriptions: {}, details: {},
        variants: { create: [{ sku: randomUUID().toUpperCase(), options: { size: "M" } }, { sku: randomUUID().toUpperCase(), options: { size: "L" } }] } },
      include: { variants: true },
    });
    const other = await prisma.product.create({
      data: { slug: randomUUID(), names: {}, descriptions: {}, details: {},
        variants: { create: { sku: randomUUID().toUpperCase(), options: {} } } },
      include: { variants: true },
    });
    async function productOrder(status: string, time: string, lines: { variantId: string; quantity: number }[]) {
      await prisma.order.create({ data: { number: randomUUID(), status, createdAt: new Date(time), lines: { create: lines } } });
    }
    await productOrder("confirmed", `${previous}T18:00:00.000Z`, [
      ...product.variants.map(({ id }) => ({ variantId: id, quantity: 2 })),
      { variantId: other.variants[0].id, quantity: 3 },
    ]);
    await productOrder("cancelled", `${first}T00:00:00.000Z`, [{ variantId: other.variants[0].id, quantity: 20 }]);
    await productOrder("awaiting_payment", `${first}T00:00:00.000Z`, [{ variantId: other.variants[0].id, quantity: 20 }]);
    await productOrder("delivered", `${first}T18:00:00.000Z`, [{ variantId: other.variants[0].id, quantity: 20 }]);
    expect(await (await allowed(day(first), "products")).json()).toEqual({ items: [
      { productId: product.id, slug: product.slug, units: 4 },
      { productId: other.id, slug: other.slug, units: 3 },
    ] });

    async function customer() {
      const user = await prisma.user.create({ data: {
        email: `${randomUUID()}@example.test`, kind: "CUSTOMER", status: "ACTIVE", passwordHash: "unused",
      } });
      return prisma.customer.create({ data: {
        userId: user.id, name: "Report buyer", phone: "+8801700000000", locale: "en", preferences: {},
      } });
    }
    const returning = await customer();
    const newcomer = await customer();
    async function customerOrder(customerId: string, status: string, time: string) {
      await prisma.order.create({ data: { customerId, status, number: randomUUID(), createdAt: new Date(time) } });
    }
    await customerOrder(returning.id, "confirmed", `${previous}T17:59:59.999Z`);
    await customerOrder(returning.id, "packed", `${previous}T18:00:00.000Z`);
    await customerOrder(newcomer.id, "cancelled", `${previous}T16:00:00.000Z`);
    await customerOrder(newcomer.id, "confirmed", `${first}T00:00:00.000Z`);
    await customerOrder(newcomer.id, "awaiting_payment", `${first}T12:00:00.000Z`);
    await customerOrder(returning.id, "delivered", `${first}T18:00:00.000Z`);
    expect((await denied(day(first), "customers")).status).toBe(403);
    expect((await allowed(`from=${second}&to=${first}`, "customers")).status).toBe(400);
    expect(await (await allowed(`from=${first}&to=${second}`, "customers")).json()).toEqual({
      distinctBuyers: 2, repeatOrders: 2,
      series: [
        { date: first, distinctBuyers: 2, repeatOrders: 1 },
        { date: second, distinctBuyers: 1, repeatOrders: 1 },
      ],
    });
    expect(await (await allowed(day(`${year}-01-04`), "customers")).json()).toEqual({
      distinctBuyers: 0, repeatOrders: 0, series: [],
    });
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    await prisma.$disconnect();
  }
});
