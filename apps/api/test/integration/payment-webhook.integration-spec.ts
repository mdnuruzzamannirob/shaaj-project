import { createHash, randomUUID } from "node:crypto";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import express from "express";
import { afterAll, expect, test } from "vitest";
import { createPrismaClient } from "../../src/infrastructure/database/prisma.service.ts";
import { createPaymentWebhooksRouter } from "../../src/modules/payments/payment-webhooks.routes.ts";
import { expireDueStockHolds } from "../../src/modules/inventory/processors/stock-expiry.processor.ts";
import { reserveOrderStock } from "../../src/modules/inventory/services/stock-reservation.service.ts";

const databaseUrl = process.env.TEST_DATABASE_URL;
if (!databaseUrl || new URL(databaseUrl).pathname !== "/shaaj_test") throw new Error("Use the isolated shaaj_test database");
const prisma = createPrismaClient(databaseUrl);
afterAll(() => prisma.$disconnect());

// Exercise the mounted HTTP boundary with controlled verified provider evidence;
// adapter wire formats are covered by the gateway-specific integration suites.
for (const provider of ["bkash", "sslcommerz"] as const) {
  test(`${provider} concurrent, late and reused-transaction callbacks preserve stock and confirmation`, async () => {
    const suffix = randomUUID();
    const product = await prisma.product.create({
      data: { slug: `callbacks-${suffix}`, names: {}, descriptions: {}, details: {},
        variants: { create: { sku: `CALLBACK-${suffix.toUpperCase()}`, options: {} } } },
      include: { variants: true },
    });
    const buyer = await prisma.user.create({ data: { email: `${randomUUID()}@example.test`, kind: "CUSTOMER", status: "ACTIVE",
      verifiedAt: new Date(), passwordHash: "unused", customer: { create: { name: "Callback buyer", phone: "+8801700000000",
        locale: "en", preferences: {} } } }, include: { customer: true } });
    const warehouse = await prisma.warehouse.create({ data: { code: suffix, name: "Callbacks", active: true } });
    const stock = await prisma.stock.create({ data: { warehouseId: warehouse.id, variantId: product.variants[0].id, onHand: 8 } });
    const signature = "fixture-callback-proof";
    const invoices = new Map<string, string>();
    let transactionReference: string | undefined;
    let fail = false;
    let executions = 0;
    const evidence = (reference: string) => ({
      reference, transactionReference: transactionReference ?? `trx-${reference}`, amount: 1000n, currency: "BDT",
      invoice: invoices.get(reference),
    });
    const router = createPaymentWebhooksRouter(prisma, {
      bkash: {
        accessToken: async () => "fixture-token",
        openCheckout: async () => { throw new Error("Unused"); },
        executePayment: async (reference) => { executions++; return evidence(reference); },
        queryPayment: async (reference) => { if (fail) throw new Error("Unavailable"); return evidence(reference); },
      },
      sslcommerz: {
        openCheckout: async () => { throw new Error("Unused"); },
        verifyPayment: async (id) => {
          if (fail) throw new Error("Unavailable");
          return { ...evidence(id), validationId: id, originalAmount: 1000n, originalCurrency: "BDT", flagged: false };
        },
      },
    });
    const server = express().use(router).listen(0, "127.0.0.1");
    await once(server, "listening");
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const callback = (reference: string) => provider === "bkash"
      ? fetch(`${base}/bkash/callback?${new URLSearchParams({ paymentID: reference, signature, status: "success" })}`)
      : fetch(`${base}/sslcommerz/callback`, { method: "POST", body: new URLSearchParams({ tran_id: reference, val_id: reference }) });
    async function attempt() {
      const number = randomUUID();
      const reference = randomUUID().replaceAll("-", "").slice(0, 30);
      const order = await prisma.order.create({ data: {
        number, status: "pending", paymentMethod: provider, total: 1000n, customerId: buyer.customer!.id,
        lines: { create: { variantId: product.variants[0].id, quantity: 1 } },
      } });
      await prisma.$transaction((tx) => reserveOrderStock(tx, order.id, [warehouse.id], 600));
      await prisma.order.update({ where: { id: order.id }, data: { status: "awaiting_payment" } });
      const payment = await prisma.payment.create({ data: {
        orderId: order.id, provider, reference, amount: 1000n, currency: "BDT", status: "pending",
        callbackProof: createHash("sha256").update(signature).digest("hex"),
      } });
      invoices.set(reference, number);
      return { order, payment, reference };
    }
    async function assertUnconfirmed(id: string) {
      expect(await prisma.orderEvent.count({ where: { orderId: id, status: "confirmed" } })).toBe(0);
      expect((await prisma.order.findUniqueOrThrow({ where: { id } })).status).not.toBe("confirmed");
    }
    try {
      const first = await attempt();
      const concurrent = await Promise.all([callback(first.reference), callback(first.reference), callback(first.reference)]);
      expect(concurrent.map(({ status }) => status)).toEqual([200, 200, 200]);
      expect((await callback(first.reference)).status).toBe(200);
      expect(await prisma.payment.count({ where: { orderId: first.order.id, status: "paid" } })).toBe(1);
      expect(await prisma.orderEvent.count({ where: { orderId: first.order.id, status: "confirmed" } })).toBe(1);
      const notices = await prisma.notification.findMany({
        where: { userId: buyer.id, eventKey: { endsWith: `payment.verified:${first.payment.id}` } }, orderBy: { channel: "asc" },
      });
      expect(notices.map(({ channel, status }) => ({ channel, status }))).toEqual([
        { channel: "email", status: "queued" }, { channel: "in_app", status: "available" },
      ]);
      if (provider === "bkash") expect(executions).toBe(1);
      expect(await prisma.reservation.findMany({ where: { line: { orderId: first.order.id } }, select: { status: true, expiresAt: true } }))
        .toEqual([{ status: "active", expiresAt: null }]);

      const reused = await attempt();
      transactionReference = `trx-${first.reference}`;
      expect((await callback(reused.reference)).status).toBe(409);
      expect(await prisma.payment.findUniqueOrThrow({ where: { id: reused.payment.id } }))
        .toMatchObject({ status: "review", reviewReason: "duplicate_transaction_reference", verifiedAt: null });
      await assertUnconfirmed(reused.order.id);
      expect(await prisma.notification.count({ where: { eventKey: { endsWith: `payment.verified:${reused.payment.id}` } } })).toBe(0);
      transactionReference = undefined;

      const late = await attempt();
      await prisma.order.update({ where: { id: late.order.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
      await expireDueStockHolds(prisma);
      expect((await prisma.stock.findUniqueOrThrow({ where: { id: stock.id } })).reserved).toBe(2);
      expect((await callback(late.reference)).status).toBe(200);
      expect((await callback(late.reference)).status).toBe(200);
      expect(await prisma.payment.findUniqueOrThrow({ where: { id: late.payment.id } }))
        .toMatchObject({ status: "review", reviewReason: "hold_unavailable", verifiedAt: expect.any(Date), transactionReference: `trx-${late.reference}` });
      await assertUnconfirmed(late.order.id);
      expect((await prisma.stock.findUniqueOrThrow({ where: { id: stock.id } })).reserved).toBe(2);
      expect(await prisma.reservation.count({ where: { line: { orderId: late.order.id }, status: "active" } })).toBe(0);

      // The deadline alone blocks confirmation before the expiry worker releases stock.
      const overdue = await attempt();
      await prisma.order.update({ where: { id: overdue.order.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
      const racing = await Promise.all([callback(overdue.reference), expireDueStockHolds(prisma)]);
      expect((racing[0] as Response).status).toBe(200);
      await expireDueStockHolds(prisma);
      await assertUnconfirmed(overdue.order.id);
      expect(await prisma.payment.findUniqueOrThrow({ where: { id: overdue.payment.id } }))
        .toMatchObject({ status: "review", reviewReason: "hold_unavailable", verifiedAt: expect.any(Date) });
      expect((await prisma.stock.findUniqueOrThrow({ where: { id: stock.id } })).reserved).toBe(2);

      // Verification outage must be retryable even after expiry; no capture is inferred.
      const retry = await attempt();
      await prisma.order.update({ where: { id: retry.order.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
      await expireDueStockHolds(prisma);
      fail = true;
      expect((await callback(retry.reference)).status).toBe(503);
      expect(await prisma.payment.findUniqueOrThrow({ where: { id: retry.payment.id } }))
        .toMatchObject({ status: "void", verifiedAt: null, reviewReason: null });
      fail = false;
      expect((await callback(retry.reference)).status).toBe(200);
      await assertUnconfirmed(retry.order.id);
      expect((await prisma.stock.findUniqueOrThrow({ where: { id: stock.id } })).reserved).toBe(2);
    } finally {
      await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    }
  });
}
