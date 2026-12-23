import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { parseSetCookie } from "cookie";
import { expect, test } from "vitest";
import { createApp } from "../../src/app.ts";
import { loadCheckoutPolicy } from "../../src/config/checkout.config.ts";
import { createPrismaClient } from "../../src/infrastructure/database/prisma.service.ts";
import { createBkashProvider } from "../../src/integrations/payment/bkash/bkash.provider.ts";
import { createSession } from "../../src/modules/auth/services/session.service.ts";
import { requestPaidCancellationRefund, transitionRefund } from "../../src/modules/refunds/refunds.service.ts";
import { packOrder } from "../../src/modules/orders/services/order-fulfillment.service.ts";
import { cancelOrder } from "../../src/modules/orders/services/order-cancellation.service.ts";

const connectionString = process.env.TEST_DATABASE_URL;
if (!connectionString || new URL(connectionString).pathname !== "/shaaj_test") throw new Error("Use the isolated shaaj_test database");

test("bKash sandbox opens and independently verifies payment against the frozen BDT total", async () => {
  const prisma = createPrismaClient(connectionString);
  const token = randomUUID();
  const origin = "https://checkout.example.test";
  const callbackPath = "/payments/bkash/callback";
  const callbackUrl = `https://callback.example.test/api/v1${callbackPath}`;
  const calls: string[] = [];
  const invoices = new Map<string, string>();
  let mismatchOnCreate = false;
  let mismatchOnVerify = false;
  const bkash = createBkashProvider({
    username: "fixture-user", password: "fixture-password", appKey: "fixture-key", appSecret: "fixture-secret", callbackUrl,
  }, async (input, init) => {
    const url = new URL(String(input));
    expect(url.origin).toBe("https://tokenized.sandbox.bka.sh");
    expect(init?.method).toBe("POST");
    expect(init?.redirect).toBe("error");
    calls.push(url.pathname);
    const headers = new Headers(init?.headers);
    const body = JSON.parse(String(init?.body));
    if (url.pathname.endsWith("/auth/grant-token")) {
      expect(headers.get("username")).toBe("fixture-user");
      expect(body).toEqual({ app_key: "fixture-key", app_secret: "fixture-secret" });
      return Response.json({ id_token: "fixture-token", refresh_token: "fixture-refresh", expires_in: "3600" });
    }
    expect(headers.get("authorization")).toBe("fixture-token");
    expect(headers.get("x-app-key")).toBe("fixture-key");
    if (url.pathname.endsWith("/payment/execute") || url.pathname.endsWith("/query/payment")) {
      expect(invoices.has(body.paymentId)).toBe(true);
      if (!mismatchOnVerify && url.pathname.endsWith("/payment/execute")) return new Response(null, { status: 504 });
      return Response.json({
        paymentId: body.paymentId, merchantInvoice: invoices.get(body.paymentId), amount: mismatchOnVerify ? "27.47" : "27.46",
        trxId: `trx-${body.paymentId}`, transactionStatus: "Completed", intent: "sale", currency: "BDT",
      });
    }
    expect(url.pathname).toBe("/v2/tokenized-checkout/payment/create");
    expect(body).toEqual({
      payerReference: expect.any(String), callbackURL: callbackUrl, amount: "27.46", currency: "BDT",
      intent: "sale", merchantInvoiceNumber: expect.any(String),
    });
    const paymentId = `fixture-${body.payerReference}`;
    invoices.set(paymentId, body.merchantInvoiceNumber);
    return Response.json({
      paymentId, bkashURL: `https://sandbox.payment.bkash.com/?paymentId=${paymentId}`,
      successCallbackURL: `${callbackUrl}?paymentID=${paymentId}&status=success&signature=fixture-signature`,
      amount: mismatchOnCreate ? "27.47" : "27.46", currency: "BDT",
      merchantInvoiceNumber: body.merchantInvoiceNumber, transactionStatus: "Initiated",
    });
  });
  const policy = loadCheckoutPolicy({
    CHECKOUT_TAX_RATE_BP: "200", CHECKOUT_TAX_ROUNDING: "half-up", CHECKOUT_COD_MAX_PAISA: "2000",
  })!;
  const app = createApp(prisma, undefined, {
    origins: new Map([[origin, "CUSTOMER"]]), key: randomBytes(32), secureCookies: false,
  }, undefined, undefined, { ...policy, bkashHoldSeconds: 600 }, { bkash });
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1`;

  function guest() {
    const cookies = new Map<string, string>();
    let csrf: string | undefined;
    async function request(path: string, method: string, body?: object, key?: string, useCsrf = true) {
      const headers = new Headers({ Origin: origin });
      headers.set("Cookie", [...cookies].map(([name, value]) => `${name}=${value}`).join("; "));
      if (csrf && useCsrf) headers.set("X-CSRF-Token", csrf);
      if (key) headers.set("Idempotency-Key", key);
      if (body) headers.set("Content-Type", "application/json");
      const response = await fetch(base + path, { method, headers, body: body && JSON.stringify(body) });
      for (const header of response.headers.getSetCookie()) {
        const cookie = parseSetCookie(header);
        if (cookie?.value) cookies.set(cookie.name, cookie.value);
      }
      return response;
    }
    return {
      request,
      async initialize() { csrf = (await (await request("/auth/csrf", "GET")).json()).csrfToken; },
    };
  }

  try {
    const location = await prisma.location.create({ data: { code: "91", level: "division", name: "bKash fixture" } });
    const method = await prisma.shippingMethod.create({
      data: { name: "bKash fixture", carrier: "Manual", fee: 700n, active: true,
        zone: { create: { name: "bKash fixture", active: true, locations: { create: { locationId: location.id } } } } },
    });
    const media = await prisma.media.create({
      data: { objectKey: `bkash/${token}`, mime: "image/webp", bytes: 10, altText: "Shirt", variants: [] },
    });
    const product = await prisma.product.create({
      data: { slug: `bkash-${token}`, status: "published", publishedAt: new Date(), names: { en: "Shirt" },
        descriptions: {}, details: {}, media: { create: { mediaId: media.id, position: 1 } },
        variants: { create: { sku: `BKASH-${token.toUpperCase()}`, options: { size: "M", color: "Blue" },
          price: { create: { regular: 2006n } } } } },
      select: { variants: { select: { id: true } } },
    });
    const variantId = product.variants[0].id;
    const warehouse = await prisma.warehouse.create({ data: { code: `BKASH-${token}`, name: "bKash fixture", active: true } });
    const stock = await prisma.stock.create({ data: { variantId, warehouseId: warehouse.id, onHand: 3 } });
    const address = { locationId: location.id, recipient: "Asha", street: "Road 4", phone: "+8801700000000" };
    async function place(client: ReturnType<typeof guest>, visitKey?: string) {
      await client.initialize();
      expect((await client.request(`/cart/items/${variantId}`, "PUT", { quantity: 1 })).status).toBe(200);
      const quote = await client.request("/checkout/quotes", "POST", { address, methodId: method.id }, randomUUID());
      expect(quote.status).toBe(200);
      const priced = await quote.json();
      expect(priced).toMatchObject({ methods: ["bkash"], total: 2746 });
      const orderKey = randomUUID();
      const body = { quoteId: priced.id, provider: "bkash", visitKey };
      const placed = await client.request("/orders", "POST", body, orderKey);
      expect(placed.status).toBe(200);
      const order = await placed.json();
      expect(order).toMatchObject({ status: "awaiting_payment", total: 2746 });
      if (visitKey) {
        const replay = await client.request("/orders", "POST", body, orderKey);
        expect(await replay.json()).toEqual(order);
      }
      return { orderId: order.id as string, provider: "bkash" };
    }

    const shopper = guest();
    const stranger = guest();
    const visitKey = randomUUID();
    await prisma.visit.create({ data: { visitKey } });
    const request = await place(shopper, visitKey);
    const differentOrder = await place(stranger, visitKey);
    expect(await prisma.visit.findUnique({ where: { visitKey } })).toMatchObject({ orderId: request.orderId });
    const disputedBuyer = guest();
    const disputedOrder = await place(disputedBuyer);
    const key = randomUUID();
    const init = "/payments/init";
    expect((await shopper.request(init, "POST", request, key, false)).status).toBe(403);
    expect((await stranger.request(init, "POST", request, key)).status).toBe(409);
    expect(calls).toEqual([]);

    await prisma.price.update({ where: { variantId }, data: { regular: 12_000n } });
    const concurrent = await Promise.all([1, 2].map(() => shopper.request(init, "POST", request, key)));
    expect(concurrent.some(({ status }) => status === 200)).toBe(true);
    expect(concurrent.every(({ status }) => status === 200 || status === 409)).toBe(true);
    const opened = await concurrent.find(({ status }) => status === 200)!.json();
    const reference = `fixture-${request.orderId}`;
    const hostedUrl = `https://sandbox.payment.bkash.com/?paymentId=${reference}`;
    expect(opened).toEqual({ id: expect.any(String), url: hostedUrl, expiresAt: expect.any(String) });
    const replay = await shopper.request(init, "POST", request, key);
    expect(await replay.json()).toEqual(opened);
    expect((await shopper.request(init, "POST", request, randomUUID())).status).toBe(409);
    expect(calls).toEqual(["/v2/tokenized-checkout/auth/grant-token", "/v2/tokenized-checkout/payment/create"]);
    expect(await prisma.payment.findMany({
      where: { orderId: request.orderId },
      select: { id: true, amount: true, status: true, reference: true, verifiedAt: true, collectedAt: true },
    })).toEqual([{ id: opened.id, amount: 2746n, status: "pending", reference, verifiedAt: null, collectedAt: null }]);

    mismatchOnCreate = true;
    expect((await stranger.request(init, "POST", differentOrder, randomUUID())).status).toBe(503);
    expect((await prisma.payment.findFirstOrThrow({ where: { orderId: differentOrder.orderId } })).status).toBe("review");
    expect((await stranger.request(init, "POST", differentOrder, randomUUID())).status).toBe(409);
    expect(calls).toHaveLength(3);

    const callback = (paymentId: string, signature = "fixture-signature", status = "success") =>
      fetch(`${base}${callbackPath}?${new URLSearchParams({ paymentID: paymentId, signature, status })}`);
    expect((await callback(reference, "invalid")).status).toBe(403);
    expect((await callback(reference, "fixture-signature", "cancel")).status).toBe(200);
    expect(calls).toHaveLength(3);
    expect((await callback(reference)).status).toBe(200);
    expect(calls.slice(3)).toEqual(["/v2/tokenized-checkout/payment/execute", "/v2/tokenized-checkout/query/payment"]);
    expect((await callback(reference)).status).toBe(200);
    expect(calls).toHaveLength(5);
    expect(await prisma.payment.findUniqueOrThrow({ where: { id: opened.id } }))
      .toMatchObject({ status: "paid", transactionReference: `trx-${reference}`, verifiedAt: expect.any(Date) });
    const receipt = await shopper.request(`/orders/${request.orderId}`, "GET");
    expect(await receipt.json()).toMatchObject({
      status: "confirmed", payment: { id: opened.id, provider: "bkash", status: "paid", amount: 2746 },
    });
    expect(await prisma.orderEvent.count({ where: { orderId: request.orderId, status: "confirmed" } })).toBe(1);
    expect(await prisma.reservation.findMany({
      where: { line: { orderId: request.orderId } }, select: { status: true, expiresAt: true },
    })).toEqual([{ status: "active", expiresAt: null }]);
    expect((await shopper.request(init, "POST", request, key)).status).toBe(409);

    mismatchOnCreate = false;
    expect((await disputedBuyer.request(init, "POST", disputedOrder, randomUUID())).status).toBe(200);
    mismatchOnVerify = true;
    expect((await callback(`fixture-${disputedOrder.orderId}`)).status).toBe(409);
    expect(await prisma.payment.findFirstOrThrow({ where: { orderId: disputedOrder.orderId } }))
      .toMatchObject({ status: "review", reviewReason: "verification_mismatch", verifiedAt: null });
    expect((await disputedBuyer.request(`/orders/${disputedOrder.orderId}/cancel`, "POST", { reason: "Cancel disputed checkout" }, randomUUID())).status).toBe(409);
    expect(await prisma.orderEvent.count({ where: { orderId: disputedOrder.orderId, status: "confirmed" } })).toBe(0);
    expect((await prisma.stock.findUniqueOrThrow({ where: { id: stock.id } })).reserved).toBe(3);

    // A paid shopper cancellation is held for finance review; retries must not release stock twice.
    const cancelKey = randomUUID();
    const cancelPath = `/orders/${request.orderId}/cancel`;
    const reason = { reason: "Customer changed their mind" };
    expect((await stranger.request(cancelPath, "POST", reason, randomUUID())).status).toBe(404);
    expect((await shopper.request(cancelPath, "POST", reason, cancelKey, false)).status).toBe(403);
    const cancels = await Promise.all([shopper.request(cancelPath, "POST", reason, cancelKey), shopper.request(cancelPath, "POST", reason, cancelKey)]);
    expect(cancels.map((response) => response.status)).toEqual([200, 200]);
    expect((await shopper.request(cancelPath, "POST", { reason: "Changed" }, cancelKey)).status).toBe(409);
    expect(await prisma.payment.findUniqueOrThrow({ where: { id: opened.id } })).toMatchObject({ status: "review", reviewReason: "cancellation_refund_review" });
    expect(await prisma.order.findUniqueOrThrow({ where: { id: request.orderId } })).toMatchObject({ status: "confirmed" });
    expect(await prisma.reservation.count({ where: { line: { orderId: request.orderId }, status: "active" } })).toBe(1);
    expect(await prisma.orderEvent.count({ where: { orderId: request.orderId, status: "refund_review_pending" } })).toBe(1);

    const permissions = await Promise.all(["refunds.create", "refunds.transition", "orders.transition"].map((code) =>
      prisma.permission.upsert({ where: { code }, create: { code, description: code }, update: {} })));
    const role = await prisma.role.create({ data: { name: randomUUID(), permissions: { create: permissions.map(({ id }) => ({ permissionId: id })) } } });
    const staff = await prisma.user.create({ data: { email: `${randomUUID()}@example.test`, passwordHash: "unused", kind: "STAFF", status: "ACTIVE", roles: { create: { roleId: role.id } } } });
    const { session } = await createSession(prisma, staff.id);
    const actor = { userId: staff.id, sessionId: session.id };
    await prisma.order.update({ where: { id: request.orderId }, data: { riskStatus: "cleared" } });
    await expect(packOrder(prisma, actor, request.orderId, randomUUID(), "Must not pack during refund review"))
      .rejects.toMatchObject({ status: 409 });
    const refundKey = randomUUID();
    const refundInput = { paymentId: opened.id, reason: "Approve cancellation review" };
    const [refund, refundReplay] = await Promise.all([requestPaidCancellationRefund(prisma, actor, refundKey, refundInput), requestPaidCancellationRefund(prisma, actor, refundKey, refundInput)]);
    expect(refundReplay).toEqual(refund);
    const refundId = (refund as { id: string }).id;
    expect(await prisma.order.findUniqueOrThrow({ where: { id: request.orderId } })).toMatchObject({ status: "cancelled" });
    expect(await prisma.reservation.count({ where: { line: { orderId: request.orderId }, status: "released" } })).toBe(1);
    expect(await prisma.refund.count({ where: { paymentId: opened.id } })).toBe(1);
    await transitionRefund(prisma, actor, randomUUID(), refundId, { action: "approve", reason: "Approved", merchandiseCredit: 2006, shippingCredit: 700, taxCredit: 40 });
    expect(await prisma.refund.findUniqueOrThrow({ where: { id: refundId } })).toMatchObject({ status: "approved", amount: 2746n });
    await transitionRefund(prisma, actor, randomUUID(), refundId, { action: "process", reason: "Released for processing" });
    const verifiedRefund = { action: "verify" as const, reason: "Matched external evidence", reference: `refund-${token}`,
      sourceReference: `trx-${reference}`, merchandiseCredit: 2006, shippingCredit: 700, taxCredit: 40 };
    await expect(transitionRefund(prisma, actor, randomUUID(), refundId, { ...verifiedRefund, sourceReference: "wrong-capture" }))
      .rejects.toMatchObject({ status: 409 });
    const verifyKey = randomUUID();
    const verified = await transitionRefund(prisma, actor, verifyKey, refundId, verifiedRefund);
    expect(await transitionRefund(prisma, actor, verifyKey, refundId, verifiedRefund)).toEqual(verified);
    expect(await prisma.payment.findUniqueOrThrow({ where: { id: opened.id } })).toMatchObject({ status: "refunded" });
    expect(await prisma.refund.findUniqueOrThrow({ where: { id: refundId } })).toMatchObject({ status: "refunded", reference: verifiedRefund.reference });

    await prisma.price.update({ where: { variantId }, data: { regular: 2006n } });
    mismatchOnVerify = false;
    const secondBuyer = guest();
    const second = await place(secondBuyer);
    expect((await secondBuyer.request(init, "POST", second, randomUUID())).status).toBe(200);
    expect((await callback(`fixture-${second.orderId}`)).status).toBe(200);
    const staffKey = randomUUID();
    const staffActor = { staffId: staff.id, sessionId: session.id };
    const [staffCancel, staffReplay] = await Promise.all([
      cancelOrder(prisma, second.orderId, staffKey, "Staff cancellation", staffActor),
      cancelOrder(prisma, second.orderId, staffKey, "Staff cancellation", staffActor),
    ]);
    expect(staffCancel).toEqual({ id: second.orderId, status: "refund_review_pending" });
    expect(staffReplay).toEqual(staffCancel);
    await prisma.session.update({ where: { id: session.id }, data: { revokedAt: new Date() } });
    await expect(cancelOrder(prisma, second.orderId, staffKey, "Staff cancellation", staffActor)).rejects.toMatchObject({ status: 403 });

    await prisma.stock.update({ where: { id: stock.id }, data: { onHand: 4 } });
    const unpaidBuyer = guest();
    const unpaid = await place(unpaidBuyer);
    const unpaidSession = await (await unpaidBuyer.request(init, "POST", unpaid, randomUUID())).json();
    const unpaidKey = randomUUID();
    const unpaidPath = `/orders/${unpaid.orderId}/cancel`;
    const foreignAttempt = await prisma.payment.create({ data: { orderId: unpaid.orderId, provider: "sslcommerz", status: "pending",
      amount: 2746n, currency: "BDT", reference: randomUUID() } });
    expect((await unpaidBuyer.request(unpaidPath, "POST", reason, randomUUID())).status).toBe(409);
    await prisma.payment.delete({ where: { id: foreignAttempt.id } });
    const unpaidCancels = await Promise.all([
      unpaidBuyer.request(unpaidPath, "POST", reason, unpaidKey), unpaidBuyer.request(unpaidPath, "POST", reason, unpaidKey),
    ]);
    expect(unpaidCancels.map((response) => response.status)).toEqual([200, 200]);
    expect(await prisma.order.findUniqueOrThrow({ where: { id: unpaid.orderId } })).toMatchObject({ status: "cancelled" });
    expect(await prisma.payment.findUniqueOrThrow({ where: { id: unpaidSession.id } })).toMatchObject({ status: "void" });
    expect(await prisma.reservation.count({ where: { line: { orderId: unpaid.orderId }, status: "released" } })).toBe(1);
    expect(await prisma.orderEvent.count({ where: { orderId: unpaid.orderId, status: "cancelled" } })).toBe(1);
    // A verified late capture is never applied to the cancelled order.
    expect((await callback(`fixture-${unpaid.orderId}`)).status).toBe(200);
    expect(await prisma.payment.findUniqueOrThrow({ where: { id: unpaidSession.id } })).toMatchObject({ status: "review", reviewReason: "hold_unavailable", verifiedAt: expect.any(Date) });
    expect((await prisma.order.findUniqueOrThrow({ where: { id: unpaid.orderId } })).status).toBe("cancelled");
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    await prisma.$disconnect();
  }
});
