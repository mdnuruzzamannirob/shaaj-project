import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { parseSetCookie } from "cookie";
import { expect, test } from "vitest";
import { createApp } from "../../src/app.ts";
import { loadSmsProvider } from "../../src/config/sms.config.ts";
import { createPrismaClient } from "../../src/infrastructure/database/prisma.service.ts";
import { createTwilioProvider } from "../../src/integrations/sms/twilio/twilio.provider.ts";
import { createSession } from "../../src/modules/auth/services/session.service.ts";
import { signAccessToken } from "../../src/modules/auth/services/token.service.ts";
import { processEmailNotifications } from "../../src/modules/notifications/processors/email.processor.ts";
import { queueOrderNotice } from "../../src/modules/notifications/services/notifications.service.ts";
import { processSmsNotifications } from "../../src/modules/notifications/processors/sms.processor.ts";
import { queueSmsNotification } from "../../src/modules/notifications/services/sms-notification.service.ts";

const url = process.env.TEST_DATABASE_URL;
if (!url || new URL(url).pathname !== "/shaaj_test") throw new Error("Use the isolated shaaj_test database");

test("customer preferences gate a durable SMS queue and concurrent submits", async () => {
  const prisma = createPrismaClient(url);
  const key = randomBytes(32);
  const origin = "https://preferences.example.test";
  const server = createApp(prisma, undefined, { origins: new Map([[origin, "CUSTOMER"]]), key, secureCookies: false })
    .listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1`;
  const path = base + "/me/preferences";
  async function customer(verified: boolean) {
    const user = await prisma.user.create({ data: { email: `${randomUUID()}@example.test`, kind: "CUSTOMER", status: "ACTIVE",
      verifiedAt: verified ? new Date() : null, passwordHash: "unused", customer: {
        create: { name: "Notification fixture", phone: "+8801700000000", locale: "bn", preferences: { theme: "system", smsEnabled: "legacy" } },
      } }, include: { customer: true } });
    const { session } = await createSession(prisma, user.id);
    const access = await signAccessToken(key, user.id, session.id, "CUSTOMER", new Date(Date.now() + 600_000));
    const proof = await fetch(base + "/auth/csrf", { headers: { Origin: origin } });
    const csrf = (await proof.json()).csrfToken;
    const cookies = proof.headers.getSetCookie().map((cookie) => parseSetCookie(cookie))
      .map(({ name, value }) => `${name}=${value}`).join("; ");
    return {
      userId: user.id, customerId: user.customer!.id,
      request(body?: object, retry = randomUUID(), withProof = true, endpoint = path, method = body ? "PATCH" : "GET") {
        const headers = new Headers({ Origin: origin, Cookie: `shaaj_customer_access=${access}; ${cookies}` });
        if (body || method === "PUT") {
          headers.set("Content-Type", "application/json");
          headers.set("Idempotency-Key", retry);
          if (withProof) headers.set("X-CSRF-Token", csrf);
        }
        return fetch(endpoint, { method, headers, body: body && JSON.stringify(body) });
      },
    };
  }
  try {
    expect(loadSmsProvider({})).toBeUndefined();
    expect(() => loadSmsProvider({ TWILIO_SMS_ENABLED: "true" })).toThrow();
    const buyer = await customer(true);
    const other = await customer(false);
    expect((await fetch(path)).status).toBe(403);
    expect(await (await buyer.request()).json()).toEqual({ emailEnabled: true, smsEnabled: false, inAppEnabled: true });
    expect((await buyer.request({ smsEnabled: true }, randomUUID(), false)).status).toBe(403);
    expect((await buyer.request({ securityAlerts: false })).status).toBe(400);
    const sms = { userId: buyer.userId, eventKey: randomUUID(), message: "Fixture order update" };
    const enqueue = (input = sms) => prisma.$transaction((tx) => queueSmsNotification(tx, input));
    expect(await enqueue()).toBe(false);
    const updateKey = randomUUID();
    const update = { smsEnabled: true, emailEnabled: false };
    expect((await buyer.request(update, updateKey)).status).toBe(200);
    expect((await buyer.request(update, updateKey)).status).toBe(200);
    expect((await buyer.request({ smsEnabled: false }, updateKey)).status).toBe(409);
    expect(await (await buyer.request()).json()).toEqual({ emailEnabled: false, smsEnabled: true, inAppEnabled: true });
    expect(await (await other.request()).json()).toMatchObject({ smsEnabled: false });
    expect(await prisma.customer.findUniqueOrThrow({ where: { id: buyer.customerId } }))
      .toMatchObject({ preferences: { theme: "system" } });
    expect((await other.request({ smsEnabled: true })).status).toBe(200);
    expect(await enqueue({ ...sms, userId: other.userId })).toBe(false);
    expect((await Promise.all([enqueue(), enqueue()])).sort()).toEqual([false, true]);

    let submissions = 0;
    let disconnect = false;
    const accountSid = `AC${"f".repeat(32)}`;
    const reference = `SM${"a".repeat(32)}`;
    const twilio = createTwilioProvider({ accountSid, authToken: "fixture-token", from: "+15550001111" }, async (input, options) => {
      submissions++;
      expect(String(input)).toBe(`https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`);
      expect(options?.method).toBe("POST");
      expect(options?.redirect).toBe("error");
      expect(new Headers(options?.headers).get("Authorization")).toMatch(/^Basic /);
      expect(Object.fromEntries(options?.body as URLSearchParams)).toEqual({ To: "+8801700000000", From: "+15550001111", Body: sms.message });
      if (disconnect) throw new Error("Connection interrupted after submission");
      return Response.json({ sid: reference, status: "queued" }, { status: 201 });
    });
    await Promise.all([processSmsNotifications(prisma, twilio), processSmsNotifications(prisma, twilio)]);
    expect(submissions).toBe(1);
    expect(await prisma.notification.findUniqueOrThrow({ where: { eventKey: `sms:${buyer.userId}:${sms.eventKey}` } }))
      .toMatchObject({ status: "submitted", providerReference: reference, providerStatus: "queued" });

    const optedOut = { ...sms, eventKey: randomUUID() };
    expect(await enqueue(optedOut)).toBe(true);
    expect((await buyer.request({ smsEnabled: false })).status).toBe(200);
    await processSmsNotifications(prisma, twilio);
    expect(submissions).toBe(1);
    expect(await prisma.notification.findUniqueOrThrow({ where: { eventKey: `sms:${buyer.userId}:${optedOut.eventKey}` } }))
      .toMatchObject({ status: "suppressed" });

    disconnect = true;
    expect((await buyer.request({ smsEnabled: true })).status).toBe(200);
    const ambiguous = { ...sms, eventKey: randomUUID() };
    expect(await enqueue(ambiguous)).toBe(true);
    await processSmsNotifications(prisma, twilio);
    await processSmsNotifications(prisma, twilio);
    expect(submissions).toBe(2);
    expect(await prisma.notification.findUniqueOrThrow({ where: { eventKey: `sms:${buyer.userId}:${ambiguous.eventKey}` } }))
      .toMatchObject({ status: "review", providerReference: null });

    const stale = await prisma.notification.create({ data: { userId: buyer.userId, eventKey: randomUUID(), channel: "sms",
      status: "sending", message: sms.message, updatedAt: new Date(Date.now() - 180_000) } });
    await processSmsNotifications(prisma, twilio);
    expect(await prisma.notification.findUniqueOrThrow({ where: { id: stale.id } })).toMatchObject({ status: "review" });
    expect(submissions).toBe(2);
    let throttledCalls = 0;
    const throttled = createTwilioProvider({ accountSid, authToken: "fixture-token", from: "+15550001111" }, async () => {
      throttledCalls++;
      return Response.json({ code: 20429 }, { status: 429 });
    });
    const retry = { ...sms, eventKey: randomUUID() };
    expect(await enqueue(retry)).toBe(true);
    const retryNotice = { eventKey: `sms:${buyer.userId}:${retry.eventKey}` };
    await Promise.all([processSmsNotifications(prisma, throttled), processSmsNotifications(prisma, throttled)]);
    expect(throttledCalls).toBe(1);
    expect(await prisma.notification.findUniqueOrThrow({ where: retryNotice }))
      .toMatchObject({ status: "queued", attempts: 1, nextAttemptAt: expect.any(Date) });
    await processSmsNotifications(prisma, throttled);
    expect(throttledCalls).toBe(1);
    for (let attempt = 2; attempt <= 3; attempt++) {
      await prisma.notification.update({ where: retryNotice, data: { nextAttemptAt: new Date(0) } });
      await processSmsNotifications(prisma, throttled);
      expect(throttledCalls).toBe(attempt);
    }
    expect(await prisma.notification.findUniqueOrThrow({ where: retryNotice }))
      .toMatchObject({ status: "failed", attempts: 3, nextAttemptAt: null });
    await processSmsNotifications(prisma, throttled);
    expect(throttledCalls).toBe(3);

    expect((await buyer.request({ smsEnabled: false, emailEnabled: true })).status).toBe(200);
    const order = await prisma.order.create({ data: { number: randomUUID(), status: "confirmed", customerId: buyer.customerId } });
    const queueOrder = () => prisma.$transaction((tx) => queueOrderNotice(tx, "order.placed", order.id));
    await Promise.all([queueOrder(), queueOrder()]);
    const message = `We received your SHAAJ order ${order.number}.`;
    const fetched = await (await buyer.request(undefined, randomUUID(), true, base + "/me/notifications")).json();
    expect(fetched).toMatchObject({ total: 1, items: [{ message, read: false }] });
    expect(await (await other.request(undefined, randomUUID(), true, base + "/me/notifications")).json()).toMatchObject({ total: 0 });
    const read = base + `/me/notifications/${fetched.items[0].id}/read`;
    expect((await other.request(undefined, randomUUID(), true, read, "PUT")).status).toBe(404);
    expect((await buyer.request(undefined, randomUUID(), false, read, "PUT")).status).toBe(403);
    expect((await buyer.request(undefined, randomUUID(), true, read, "PUT")).status).toBe(200);
    const savedRead = await prisma.notification.findUniqueOrThrow({ where: { id: fetched.items[0].id } });
    expect(savedRead.readAt).toBeInstanceOf(Date);
    expect((await buyer.request(undefined, randomUUID(), true, read, "PUT")).status).toBe(200);
    expect(await prisma.notification.findUniqueOrThrow({ where: { id: savedRead.id } })).toMatchObject({ readAt: savedRead.readAt });

    const sent: string[] = [];
    const mail = async (_to: string, body: string) => { sent.push(body); };
    const queuedMail = await prisma.notification.findUniqueOrThrow({ where: { eventKey: `email:${buyer.userId}:order.placed:${order.id}` } });
    // Drain any email fixtures from suites that executed before this test.
    const limit = 1 + await prisma.notification.count({ where: { channel: "email", status: "queued" } });
    await Promise.all([processEmailNotifications(prisma, mail, limit), processEmailNotifications(prisma, mail, limit)]);
    expect(sent.filter((body) => body === message)).toHaveLength(1);
    expect(await prisma.notification.findUniqueOrThrow({ where: { id: queuedMail.id } })).toMatchObject({ status: "submitted" });

    const afterSales = () => prisma.$transaction((tx) => queueOrderNotice(tx, "return.approved", order.id, "receipt-review"));
    await Promise.all([afterSales(), afterSales()]);
    const emailRetry = await prisma.notification.findUniqueOrThrow({
      where: { eventKey: `email:${buyer.userId}:return.approved:receipt-review` },
    });
    let retryCalls = 0;
    const temporarilyUnavailable = async (_to: string, message: string) => {
      if (message !== emailRetry.message) return;
      retryCalls++;
      if (retryCalls === 1) throw Object.assign(new Error("Temporary SMTP rejection"), { responseCode: 450 });
    };
    await processEmailNotifications(prisma, temporarilyUnavailable);
    expect(await prisma.notification.findUniqueOrThrow({ where: { id: emailRetry.id } }))
      .toMatchObject({ status: "queued", attempts: 1, nextAttemptAt: expect.any(Date) });
    await processEmailNotifications(prisma, temporarilyUnavailable);
    expect(retryCalls).toBe(1);
    await prisma.notification.update({ where: { id: emailRetry.id }, data: { nextAttemptAt: new Date(0) } });
    await Promise.all([processEmailNotifications(prisma, temporarilyUnavailable), processEmailNotifications(prisma, temporarilyUnavailable)]);
    expect(retryCalls).toBe(2);
    expect(await prisma.notification.findUniqueOrThrow({ where: { id: emailRetry.id } }))
      .toMatchObject({ status: "submitted", attempts: 2, nextAttemptAt: null });

  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    await prisma.$disconnect();
  }
});
