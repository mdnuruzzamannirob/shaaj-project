import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { parseSetCookie } from "cookie";
import { expect, test } from "vitest";
import { createApp } from "../../src/app.ts";
import { createPrismaClient } from "../../src/infrastructure/database/prisma.service.ts";
import { createSession } from "../../src/modules/auth/services/session.service.ts";
import { readFile } from "node:fs/promises";
import pg from "pg";
import { reserveOrderStock } from "../../src/modules/inventory/services/stock-reservation.service.ts";
import { signAccessToken } from "../../src/modules/auth/services/token.service.ts";

const url = process.env.TEST_DATABASE_URL;
if (!url || new URL(url).pathname !== "/shaaj_test") throw new Error("Use the isolated shaaj_test database");

test("risk decisions serialize with packing and retain paid rejection for refund review", async () => {
  const prisma = createPrismaClient(url);
  const key = randomBytes(32);
  const origin = "https://reviews.example.test";
  const server = createApp(prisma, undefined, {
    origins: new Map([[origin, "STAFF"]]), key, secureCookies: false,
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1`;
  const cookies = new Map<string, string>();
  let csrf = "";
  async function request(path: string, method = "GET", body?: object, retry?: string, proof = true) {
    const headers = new Headers({ Origin: origin, Cookie: [...cookies].map(([name, value]) => `${name}=${value}`).join("; ") });
    if (proof) headers.set("X-CSRF-Token", csrf);
    if (body) headers.set("Content-Type", "application/json");
    if (retry) headers.set("Idempotency-Key", retry);
    return fetch(base + path, { method, headers, body: body && JSON.stringify(body) });
  }
  const token = randomUUID();
  const product = await prisma.product.create({ data: { slug: `review-${token}`, names: {}, details: {}, descriptions: {},
    variants: { create: { sku: `REVIEW-${token.toUpperCase()}`, options: {} } } }, include: { variants: true } });
  const warehouse = await prisma.warehouse.create({ data: { code: token, name: "Risk fixture", active: true } });
  const stock = await prisma.stock.create({ data: { warehouseId: warehouse.id, variantId: product.variants[0].id, onHand: 20 } });
  async function fixture(provider = "cod", risk = "flagged", orderStatus = "confirmed") {
      const order = await prisma.order.create({ data: { number: randomUUID(), status: "pending", subtotal: 1000n, discount: 0n,
        tax: 0n, shipping: 0n, total: 1000n, paymentMethod: provider,
      riskStatus: risk, lines: { create: { variantId: product.variants[0].id, quantity: 1 } } } });
    await prisma.$transaction((tx) => reserveOrderStock(tx, order.id, [warehouse.id], null));
    await prisma.order.update({ where: { id: order.id }, data: { status: orderStatus } });
    const paid = provider !== "cod" && orderStatus === "confirmed";
    await prisma.payment.create({ data: { orderId: order.id, provider, amount: 1000n, currency: "BDT", status: paid ? "paid" : "pending",
      reference: provider === "cod" ? order.id : randomUUID(), verifiedAt: paid ? new Date() : null,
      transactionReference: paid ? randomUUID() : null } });
    const assessment = await prisma.riskReview.create({ data: { orderId: order.id, status: risk, hits: { fixture: token }, reason: "Fixture assessment" } });
    return { order, assessment };
  }
  try {
    const grants = await Promise.all(["fraud-prevention.review", "fraud-prevention.decide", "orders.transition", "refunds.create", "refunds.transition"].map((code) =>
      prisma.permission.upsert({ where: { code }, update: {}, create: { code, description: code } })));
    const role = await prisma.role.create({ data: { name: randomUUID(), permissions: { create: grants.map(({ id }) => ({ permissionId: id })) } } });
    const user = await prisma.user.create({ data: { email: `${randomUUID()}@example.test`, passwordHash: "unused", kind: "STAFF", status: "ACTIVE",
      roles: { create: { roleId: role.id } } } });
    const { session } = await createSession(prisma, user.id);
    cookies.set("shaaj_staff_access", await signAccessToken(key, user.id, session.id, "STAFF", new Date(Date.now() + 600_000)));
    const csrfResponse = await request("/auth/csrf");
    csrf = (await csrfResponse.json()).csrfToken;
    for (const header of csrfResponse.headers.getSetCookie()) {
      const cookie = parseSetCookie(header);
      if (cookie?.value) cookies.set(cookie.name, cookie.value);
    }
    const first = await fixture();
    const action = `/admin/risk-reviews/${first.assessment.id}/actions`;
    const pack = `/admin/orders/${first.order.id}/actions`;
    expect((await request(pack, "POST", { action: "pack", reason: "Pack" }, randomUUID())).status).toBe(409);
    expect((await request(action, "POST", { action: "approve", reason: "Reviewed" }, randomUUID(), false)).status).toBe(403);
    const decisionKey = randomUUID();
    const input = { action: "approve", reason: "Reviewed account evidence" };
    const decisions = await Promise.all([request(action, "POST", input, decisionKey), request(action, "POST", input, decisionKey)]);
    expect(decisions.map(({ status }) => status)).toEqual([200, 200]);
    expect(await decisions[0].json()).toEqual({ id: first.assessment.id, status: "approved", dispatchAllowed: true });
    expect(await decisions[1].json()).toEqual({ id: first.assessment.id, status: "approved", dispatchAllowed: true });
    expect((await request(action, "POST", { ...input, reason: "Changed" }, decisionKey)).status).toBe(409);
    expect(await prisma.riskReview.count({ where: { orderId: first.order.id, reviewerId: user.id } })).toBe(1);
    expect((await prisma.riskReview.findUniqueOrThrow({ where: { id: first.assessment.id } })).hits).toEqual({ fixture: token });
    const packKey = randomUUID();
    const packed = await Promise.all([request(pack, "POST", { action: "pack", reason: "Pack" }, packKey), request(pack, "POST", { action: "pack", reason: "Pack" }, packKey)]);
    expect(packed.map(({ status }) => status)).toEqual([200, 200]);
    expect(await prisma.orderEvent.count({ where: { orderId: first.order.id, status: "packed" } })).toBe(1);
    expect(await prisma.audit.count({ where: { actorId: user.id, action: "order.pack", target: `orders/${first.order.id}` } })).toBe(1);
    expect((await request(pack, "POST", { action: "pack", reason: "Pack" }, randomUUID())).status).toBe(409);
    expect(await (await request(`/admin/risk-reviews/${first.assessment.id}`)).json()).toMatchObject({
      status: "approved", assessmentStatus: "flagged", hits: { fixture: token }, decisions: [{ status: "approved", reviewerId: user.id }],
    });

    const rejected = await fixture();
    const rejectKey = randomUUID();
    const rejectedPath = `/admin/risk-reviews/${rejected.assessment.id}/actions`;
    const rejection = { action: "reject", reason: "Verified operational issue" };
    const rejectedResult = await request(rejectedPath, "POST", rejection, rejectKey);
    expect(await rejectedResult.json()).toMatchObject({ status: "rejected", dispatchAllowed: false, cancellationStatus: "cancelled" });
    expect((await request(rejectedPath, "POST", rejection, rejectKey)).status).toBe(200);
    expect((await prisma.order.findUniqueOrThrow({ where: { id: rejected.order.id } })).status).toBe("cancelled");
    expect(await prisma.reservation.count({ where: { line: { orderId: rejected.order.id }, status: "released" } })).toBe(1);
    expect((await prisma.payment.findFirstOrThrow({ where: { orderId: rejected.order.id } })).status).toBe("void");
    expect(await prisma.orderEvent.count({ where: { orderId: rejected.order.id, status: "cancelled" } })).toBe(1);

    const paid = await fixture("bkash");
    const balance = (await prisma.stock.findUniqueOrThrow({ where: { id: stock.id } })).reserved;
    const rejectedPaid = await request(`/admin/risk-reviews/${paid.assessment.id}/actions`, "POST", rejection, randomUUID());
    expect(await rejectedPaid.json()).toMatchObject({ status: "rejected", dispatchAllowed: false, cancellationStatus: "refund_review_pending" });
    expect((await prisma.order.findUniqueOrThrow({ where: { id: paid.order.id } })).status).toBe("confirmed");
    expect((await prisma.stock.findUniqueOrThrow({ where: { id: stock.id } })).reserved).toBe(balance);
    const paidPayment = await prisma.payment.findFirstOrThrow({ where: { orderId: paid.order.id } });
    expect(paidPayment).toMatchObject({ status: "review", reviewReason: "risk_rejection_refund_review", verifiedAt: expect.any(Date) });
    expect((await request(`/admin/orders/${paid.order.id}/actions`, "POST", { action: "pack", reason: "Pack" }, randomUUID())).status).toBe(409);
    const refundKey = randomUUID();
    const refundInput = { paymentId: paidPayment.id, reason: "Rejected risk review" };
    const refunds = await Promise.all([
      request("/admin/refunds", "POST", refundInput, refundKey),
      request("/admin/refunds", "POST", refundInput, refundKey),
    ]);
    expect(refunds.map(({ status }) => status)).toEqual([200, 200]);
    const refund = await refunds[0].json();
    expect(await refunds[1].json()).toEqual(refund);
    expect(await request("/admin/refunds", "POST", { ...refundInput, reason: "Changed" }, refundKey)).toHaveProperty("status", 409);
    expect(await prisma.refund.count({ where: { paymentId: paidPayment.id } })).toBe(1);
    expect(await prisma.refund.findFirstOrThrow({ where: { paymentId: paidPayment.id } })).toMatchObject({
      id: refund.id, amount: 1000n, status: "requested", returnId: null,
    });
    expect(await prisma.audit.count({ where: { actorId: user.id, action: "refund.request", target: `refunds/${refund.id}` } })).toBe(1);
    expect((await prisma.order.findUniqueOrThrow({ where: { id: paid.order.id } })).status).toBe("cancelled");
    expect(await prisma.reservation.count({ where: { line: { orderId: paid.order.id }, status: "released" } })).toBe(1);
    const approval = await request(`/admin/refunds/${refund.id}/actions`, "POST", {
      action: "approve", reason: "Approved risk cancellation", merchandiseCredit: 1000, shippingCredit: 0, taxCredit: 0,
    }, randomUUID());
    expect(approval.status).toBe(200);
    expect(await approval.json()).toMatchObject({ id: refund.id, status: "approved" });

    const reviewedPayment = await fixture("sslcommerz");
    await prisma.payment.updateMany({ where: { orderId: reviewedPayment.order.id }, data: { status: "review", reviewReason: "provider_review" } });
    expect((await request(`/admin/risk-reviews/${reviewedPayment.assessment.id}/actions`, "POST", rejection, randomUUID())).status).toBe(200);
    expect((await prisma.payment.findFirstOrThrow({ where: { orderId: reviewedPayment.order.id } })).reviewReason).toBe("provider_review");
    expect((await request("/admin/refunds", "POST", {
      paymentId: (await prisma.payment.findFirstOrThrow({ where: { orderId: reviewedPayment.order.id } })).id,
      reason: "Provider review must remain untouched",
    }, randomUUID())).status).toBe(409);

    const unpaid = await fixture("sslcommerz", "pending", "awaiting_payment");
    const unpaidApproval = await request(`/admin/risk-reviews/${unpaid.assessment.id}/actions`, "POST", input, randomUUID());
    expect(await unpaidApproval.json()).toMatchObject({ status: "approved", dispatchAllowed: false });
    expect((await request(`/admin/orders/${unpaid.order.id}/actions`, "POST", { action: "pack", reason: "Pack" }, randomUUID())).status).toBe(409);
    const missingHold = await fixture("cod", "cleared");
    await prisma.reservation.updateMany({ where: { line: { orderId: missingHold.order.id } }, data: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await request(`/admin/orders/${missingHold.order.id}/actions`, "POST", { action: "pack", reason: "Pack" }, randomUUID())).status).toBe(409);
    const booked = await fixture();
    await prisma.shipment.create({ data: { orderId: booked.order.id, carrier: "Manual", status: "booked" } });
    expect((await request(`/admin/risk-reviews/${booked.assessment.id}/actions`, "POST", input, randomUUID())).status).toBe(409);
    expect((await request("/admin/risk-reviews?from=2027-01-01T00:00:00Z&to=2026-01-01T00:00:00Z")).status).toBe(400);
    const queue = await (await request(`/admin/risk-reviews?limit=100&from=${encodeURIComponent(booked.assessment.createdAt.toISOString())}`)).json();
    expect(queue.items).toEqual(expect.arrayContaining([expect.objectContaining({ id: booked.assessment.id, status: "flagged" })]));
    expect(JSON.stringify(queue)).not.toContain("passwordHash");

    // The additive legacy migration preserves prior flags and creates one assessment only.
    const legacy = await prisma.order.create({ data: { number: randomUUID(), status: "confirmed", riskStatus: null } });
    const flaggedLegacy = await prisma.order.create({ data: { number: randomUUID(), status: "confirmed", riskStatus: "flagged" } });
    const sql = await readFile(new URL("../../prisma/migrations/20261221032000_backfill_legacy_risk_reviews/migration.sql", import.meta.url), "utf8");
    const database = new pg.Client({ connectionString: url });
    await database.connect();
    try { await database.query(sql); await database.query(sql); } finally { await database.end(); }
    expect((await prisma.order.findUniqueOrThrow({ where: { id: legacy.id } })).riskStatus).toBe("pending");
    expect(await prisma.riskReview.count({ where: { orderId: legacy.id } })).toBe(1);
    expect((await prisma.order.findUniqueOrThrow({ where: { id: flaggedLegacy.id } })).riskStatus).toBe("flagged");
    expect(await prisma.riskReview.count({ where: { orderId: flaggedLegacy.id } })).toBe(1);
    await prisma.rolePermission.deleteMany({ where: { roleId: role.id, permission: { code: "fraud-prevention.decide" } } });
    expect((await request(action, "POST", input, decisionKey)).status).toBe(403);
    expect((await request(`/admin/risk-reviews/${first.assessment.id}`)).status).toBe(200);
    await prisma.session.update({ where: { id: session.id }, data: { revokedAt: new Date() } });
    expect((await request(`/admin/risk-reviews/${first.assessment.id}`)).status).toBe(403);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    await prisma.$disconnect();
  }
});
