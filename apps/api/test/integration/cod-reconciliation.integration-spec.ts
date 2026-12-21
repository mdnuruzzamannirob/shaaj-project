import { randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import { createPrismaClient } from "../../src/infrastructure/database/prisma.service.ts";
import { processDueCodStatements } from "../../src/modules/payments/processors/cod-settlement-reconciliation.processor.ts";

const url = process.env.TEST_DATABASE_URL;
if (!url || new URL(url).pathname !== "/shaaj_test") throw new Error("Use the isolated shaaj_test database");

test("scheduled COD matching is bounded, fair and safe across competing workers", async () => {
  const prisma = createPrismaClient(url);
  const now = new Date("2001-01-01T06:00:00Z");
  const due = new Date("2001-01-01T05:00:00Z");
  const next = new Date("2001-01-01T06:15:00Z");
  const statementDate = new Date("2001-01-01");
  const gross = 50_000n;
  const amount = { gross, fee: 2500n, net: 47_500n };
  async function batch(tracking: string, options: { statementDate?: Date; nextReconcileAt?: Date; scheduledAttempts?: number } = {}) {
    return prisma.codBatch.create({ data: {
      carrier: "Pathao", reference: randomUUID(), statementDate, ...amount, status: "pending", nextReconcileAt: due, ...options,
      lines: { create: { tracking, ...amount, status: "unmatched" } },
    } });
  }
  try {
    const rows = await Promise.all(Array.from({ length: 6 }, (_, index) => batch(randomUUID(), {
      nextReconcileAt: new Date(due.getTime() + index),
    })));
    const exhausted = await batch(randomUUID(), { scheduledAttempts: 12 });
    const future = await batch(randomUUID(), { statementDate: new Date("2001-01-02") });
    const finalAttempt = await batch(randomUUID(), { scheduledAttempts: 11, nextReconcileAt: new Date(due.getTime() + 100) });

    expect(await processDueCodStatements(prisma, now)).toBe(4);
    const afterOne = await prisma.codBatch.findMany({ where: { id: { in: rows.map(({ id }) => id) } }, orderBy: { nextReconcileAt: "asc" } });
    expect(afterOne.slice(0, 2).map(({ id }) => id)).toEqual(rows.slice(4).map(({ id }) => id));
    expect(afterOne.slice(2).every(({ nextReconcileAt, lastReconciledAt, scheduledAttempts }) =>
      nextReconcileAt?.getTime() === next.getTime() && lastReconciledAt?.getTime() === now.getTime() && scheduledAttempts === 1)).toBe(true);
    const competing = await Promise.all([processDueCodStatements(prisma, now), processDueCodStatements(prisma, now)]);
    expect(competing[0] + competing[1]).toBe(3);
    expect(await processDueCodStatements(prisma, now)).toBe(0);
    expect(await prisma.codBatch.findUniqueOrThrow({ where: { id: exhausted.id } })).toMatchObject({ scheduledAttempts: 12, lastReconciledAt: null });
    expect(await prisma.codBatch.findUniqueOrThrow({ where: { id: future.id } })).toMatchObject({ scheduledAttempts: 0, lastReconciledAt: null });
    expect(await prisma.codBatch.findUniqueOrThrow({ where: { id: finalAttempt.id } })).toMatchObject({
      scheduledAttempts: 12, nextReconcileAt: null, status: "partial",
    });

    const candidate = await prisma.codBatchLine.findFirstOrThrow({ where: { batchId: rows[0].id } });
    const order = await prisma.order.create({ data: {
      number: randomUUID(), status: "delivered", paymentMethod: "cod", total: gross,
    } });
    const payment = await prisma.payment.create({ data: {
      orderId: order.id, provider: "cod", reference: order.id, amount: gross, currency: "BDT", status: "pending",
    } });
    await prisma.shipment.create({ data: {
      orderId: order.id, carrier: "Pathao", tracking: candidate.tracking, status: "delivered", deliveredAt: now,
    } });
    expect(await processDueCodStatements(prisma, next)).toBe(4);
    expect(await processDueCodStatements(prisma, next)).toBe(2);
    expect(await prisma.codBatch.findUniqueOrThrow({ where: { id: rows[0].id } })).toMatchObject({
      scheduledAttempts: 2, lastReconciledAt: next, nextReconcileAt: null, status: "reconciled",
    });
    expect(await prisma.payment.findUniqueOrThrow({ where: { id: payment.id } })).toMatchObject({ status: "paid", collectedAt: now });
    expect(await prisma.codBatchLine.count({ where: { paymentId: payment.id, status: "matched" } })).toBe(1);
    expect(await prisma.financialEvent.findUniqueOrThrow({ where: { eventKey: `cod-batch-line:${candidate.id}:fee` } }))
      .toMatchObject({ kind: "settlement_fee", amount: 2500n, direction: "debit" });
  } finally {
    await prisma.$disconnect();
  }
});
