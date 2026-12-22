import { randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import { createPrismaClient } from "../../src/infrastructure/database/prisma.service.ts";
import {
  anonymousVisitRetentionMs, loadRetentionPolicy, proofGraceMs, retentionBatchSize,
} from "../../src/modules/privacy/policies/data-retention.policy.ts";
import { processDataRetention } from "../../src/modules/privacy/processors/data-retention.processor.ts";

const url = process.env.TEST_DATABASE_URL;
if (!url || new URL(url).pathname !== "/shaaj_test") throw new Error("Use the isolated shaaj_test database");

test("retention dry run counts eligible rows and bounded application preserves references, fresh proofs and holds", async () => {
  const prisma = createPrismaClient(url);
  // Keep the sweep before the epoch fixture used by the shared session HTTP suite.
  const at = new Date("1900-06-01T00:00:00Z");
  const proofCutoff = new Date(at.getTime() - proofGraceMs);
  const justInsideGrace = new Date(proofCutoff.getTime() + 1);
  const visitCutoff = new Date(at.getTime() - anonymousVisitRetentionMs);
  const report = loadRetentionPolicy({ PRIVACY_RETENTION_MODE: "report-only" })!;
  const apply = loadRetentionPolicy({ PRIVACY_RETENTION_MODE: "apply" })!;
  expect(loadRetentionPolicy({})).toBeUndefined();
  expect(() => loadRetentionPolicy({ PRIVACY_RETENTION_MODE: "apply", PRIVACY_RETENTION_HOLDS: "typo" })).toThrow();

  try {
    const user = await prisma.user.create({ data: {
      email: `${randomUUID()}@example.test`, passwordHash: "fixture", kind: "CUSTOMER", status: "ACTIVE",
    } });
    async function createToken(purpose: string, expiresAt: Date, usedAt?: Date) {
      return prisma.token.create({ data: { purpose, userId: user.id, digest: randomUUID(), expiresAt, usedAt } });
    }
    const expiredToken = await createToken("EMAIL_VERIFICATION", proofCutoff);
    const usedToken = await createToken("PASSWORD_RESET", new Date(at.getTime() + 1), proofCutoff);
    const recentToken = await createToken("EMAIL_VERIFICATION", justInsideGrace);
    const unrelatedToken = await createToken("OPERATOR_HOLD", proofCutoff);
    const expiredProof = randomUUID();
    const recentProof = randomUUID();
    const activeReplayProof = randomUUID();

    await prisma.session.create({ data: {
      userId: user.id, expiresAt: at, revokedAt: proofCutoff, proofs: { create: { digest: expiredProof } },
    } });
    await prisma.session.create({ data: {
      userId: user.id, expiresAt: justInsideGrace, proofs: { create: { digest: recentProof } },
    } });
    await prisma.session.create({ data: {
      userId: user.id, expiresAt: new Date(at.getTime() + 1),
      proofs: { create: { digest: activeReplayProof, usedAt: proofCutoff } },
    } });

    const variant = await prisma.variant.create({ data: {
      sku: randomUUID().toUpperCase(), options: {}, product: { create: { slug: randomUUID(), names: {}, descriptions: {}, details: {} } },
    } });
    const cartData = { status: "open", lastActivityAt: proofCutoff, guestExpiresAt: proofCutoff };
    const discard = await prisma.cart.create({ data: {
      ...cartData, guestHash: randomUUID(), lines: { create: { variantId: variant.id, quantity: 1 } },
    } });
    const retained = await prisma.cart.create({ data: {
      ...cartData, guestHash: randomUUID(), lines: { create: { variantId: variant.id, quantity: 1 } },
    } });
    const recentCart = await prisma.cart.create({ data: {
      ...cartData, guestHash: randomUUID(), guestExpiresAt: justInsideGrace,
    } });
    const recovery = await prisma.abandonedCart.create({ data: {
      cartId: retained.id, activityAt: proofCutoff, status: "detected", detectedAt: proofCutoff,
      reminderState: "sent", recoveryDigest: randomUUID(), expiresAt: proofCutoff,
    } });
    const order = await prisma.order.create({ data: { number: randomUUID(), status: "confirmed", total: 1000n } });
    const attributed = await prisma.visit.create({ data: {
      visitKey: randomUUID(), orderId: order.id, createdAt: new Date(visitCutoff.getTime() - 1),
    } });
    await prisma.visit.createMany({ data: Array.from({ length: retentionBatchSize }, () => ({
      visitKey: randomUUID(), createdAt: visitCutoff,
    })) });
    const freshVisit = await prisma.visit.create({ data: {
      visitKey: randomUUID(), createdAt: new Date(visitCutoff.getTime() + 1),
    } });

    expect(await processDataRetention(prisma, report, at)).toEqual({
      tokens: 2, refreshProofs: 1, guestCarts: 2, recoveryProofs: 1, visits: retentionBatchSize + 1,
    });
    expect(await prisma.token.findUnique({ where: { id: expiredToken.id } })).not.toBeNull();
    expect(await prisma.cart.findUnique({ where: { id: discard.id } })).not.toBeNull();
    expect(await prisma.visit.findUnique({ where: { id: attributed.id } })).not.toBeNull();

    expect(await processDataRetention(prisma, { ...apply, holds: new Set(["tokens"]) }, at)).toEqual({
      refreshProofs: 1, guestCarts: 2, recoveryProofs: 1, visits: retentionBatchSize,
    });
    expect(await prisma.token.findUnique({ where: { id: expiredToken.id } })).not.toBeNull();
    expect(await prisma.sessionRefresh.findUnique({ where: { digest: expiredProof } })).toBeNull();
    expect(await prisma.sessionRefresh.count({ where: { digest: { in: [recentProof, activeReplayProof] } } })).toBe(2);
    expect(await prisma.cart.findUnique({ where: { id: discard.id } })).toBeNull();
    expect(await prisma.cartLine.count({ where: { cartId: discard.id } })).toBe(0);
    expect(await prisma.cart.findUnique({ where: { id: retained.id }, include: { lines: true } })).toMatchObject({
      guestHash: null, guestExpiresAt: proofCutoff, lines: [{ quantity: 1 }],
    });
    expect(await prisma.cart.findUnique({ where: { id: recentCart.id } })).toMatchObject({ guestHash: recentCart.guestHash });
    expect(await prisma.abandonedCart.findUnique({ where: { id: recovery.id } })).toMatchObject({
      recoveryDigest: null, expiresAt: null, reminderState: "sent",
    });
    expect(await prisma.visit.findUnique({ where: { id: attributed.id } })).toBeNull();
    expect(await prisma.order.findUnique({ where: { id: order.id } })).toEqual(order);
    expect(await prisma.visit.findUnique({ where: { id: freshVisit.id } })).not.toBeNull();

    const sweeps = await Promise.all([processDataRetention(prisma, apply, at), processDataRetention(prisma, apply, at)]);
    expect(sweeps.reduce((sum, sweep) => sum + (sweep?.tokens ?? 0), 0)).toBe(2);
    expect(sweeps.reduce((sum, sweep) => sum + (sweep?.visits ?? 0), 0)).toBe(1);
    expect(await prisma.token.count({ where: { id: { in: [expiredToken.id, usedToken.id] } } })).toBe(0);
    expect(await prisma.token.count({ where: { id: { in: [recentToken.id, unrelatedToken.id] } } })).toBe(2);
    expect(await processDataRetention(prisma, report, at)).toEqual({
      tokens: 0, refreshProofs: 0, guestCarts: 0, recoveryProofs: 0, visits: 0,
    });
  } finally {
    await prisma.$disconnect();
  }
});
