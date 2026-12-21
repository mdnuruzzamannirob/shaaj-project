import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { parseSetCookie } from "cookie";
import { expect, test } from "vitest";
import { createApp } from "../../src/app.ts";
import { createPrismaClient } from "../../src/infrastructure/database/prisma.service.ts";
import { createSession } from "../../src/modules/auth/services/session.service.ts";
import { assessOrderRisk } from "../../src/modules/fraud-prevention/services/order-risk.service.ts";
import { signAccessToken } from "../../src/modules/auth/services/token.service.ts";

const url = process.env.TEST_DATABASE_URL;
if (!url || new URL(url).pathname !== "/shaaj_test") throw new Error("Use the isolated shaaj_test database");

test("versioned risk rules retain immutable order evidence and protect activation", async () => {
  const prisma = createPrismaClient(url);
  const key = randomBytes(32);
  const origin = "https://risk.example.test";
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
  const name = `COD returns ${randomUUID()}`;
  const customerUser = await prisma.user.create({ data: { email: `${randomUUID()}@example.test`, kind: "CUSTOMER", status: "ACTIVE",
    verifiedAt: new Date(), passwordHash: "unused", customer: { create: { name: "Risk fixture", phone: "+8801700000000", locale: "en", preferences: {} } } }, include: { customer: true } });
  const customerId = customerUser.customer!.id;
  async function assess(method = "cod", account: string | null = customerId, total = 1000n) {
    const order = await prisma.order.create({ data: { number: randomUUID(), status: "confirmed", customerId: account, total, paymentMethod: method } });
    const status = await prisma.$transaction((tx) => assessOrderRisk(tx, { id: order.id, customerId: account, paymentMethod: method, total, units: 1 }));
    const review = await prisma.riskReview.findFirstOrThrow({ where: { orderId: order.id } });
    return { order, status, review };
  }
  try {
    const grants = await Promise.all(["fraud-prevention.rules.read", "fraud-prevention.rules.update"].map((code) =>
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
    const input = { name, conditions: { maxFailedDeliveries: 2, windowDays: 90 } };
    const retry = randomUUID();
    expect((await request("/admin/risk-rules", "POST", input, retry, false)).status).toBe(403);
    expect((await request("/admin/risk-rules", "POST", { ...input, conditions: { ethnicity: "invalid" } }, retry)).status).toBe(400);
    const concurrent = await Promise.all([request("/admin/risk-rules", "POST", input, retry), request("/admin/risk-rules", "POST", input, retry)]);
    expect(concurrent.map(({ status }) => status)).toEqual([200, 200]);
    const first = await concurrent[0].json();
    expect(await concurrent[1].json()).toEqual(first);
    expect(first).toMatchObject({ version: 1 });
    expect((await prisma.riskRule.findUniqueOrThrow({ where: { id: first.id } })).active).toBe(false);
    expect((await request("/admin/risk-rules", "POST", { ...input, conditions: { maxFailedDeliveries: 3 } }, retry)).status).toBe(409);
    expect((await assess()).status).toBe("pending");
    // Count distinct orders with a final RTO event in the configured window, not retries or expiry.
    for (const [method, status, days] of [["cod", "rto", 1], ["cod", "rto", 2], ["cod", "rto", 91], ["bkash", "rto", 1], ["cod", "expired", 1]] as const) {
      await prisma.order.create({ data: { number: randomUUID(), status, paymentMethod: method, customerId,
        events: { create: { status, reason: "Verified final operational outcome", createdAt: new Date(Date.now() - days * 86_400_000) } } } });
    }
    const activateKey = randomUUID();
    const path = `/admin/risk-rules/${first.id}`;
    expect((await request(path, "PATCH", { active: true }, activateKey)).status).toBe(200);
    expect((await request(path, "PATCH", { active: true }, activateKey)).status).toBe(200);
    expect((await request(path, "PATCH", { active: false }, activateKey)).status).toBe(409);
    expect((await request(path, "PATCH", { active: true, conditions: {} }, randomUUID())).status).toBe(400);
    const flagged = await assess();
    expect(flagged.status).toBe("flagged");
    expect(flagged.review.hits).toMatchObject({ rules: [{ ruleId: first.id, version: 1, signals: { failedDeliveries: 2 }, hits: ["repeated_cod_return"] }] });
    expect((await assess("cod", null)).status).toBe("pending");
    expect((await assess("bkash")).status).toBe("cleared");
    const secondResponse = await request("/admin/risk-rules", "POST", { name, conditions: { maxFailedDeliveries: 3, windowDays: 90 }, active: true }, randomUUID());
    expect(secondResponse.status).toBe(200);
    const second = await secondResponse.json();
    expect(second.version).toBe(2);
    expect(await prisma.riskRule.count({ where: { name, active: true } })).toBe(1);
    expect((await prisma.riskRule.findUniqueOrThrow({ where: { id: first.id } })).active).toBe(false);
    expect((await assess()).status).toBe("cleared");
    expect((await prisma.riskReview.findUniqueOrThrow({ where: { id: flagged.review.id } })).hits).toEqual(flagged.review.hits);
    expect(await (await request(`/admin/risk-rules?q=${encodeURIComponent(name)}&active=false`)).json()).toMatchObject({ total: 1, items: [{ id: first.id, version: 1 }] });
    expect(await prisma.audit.count({ where: { actorId: user.id, action: "risk-rule.create" } })).toBe(2);
    await prisma.rolePermission.deleteMany({ where: { roleId: role.id, permission: { code: "fraud-prevention.rules.update" } } });
    expect((await request(path, "PATCH", { active: true }, randomUUID())).status).toBe(403);
    expect((await request("/admin/risk-rules")).status).toBe(200);
  } finally {
    await prisma.riskRule.updateMany({ where: { name }, data: { active: false } });
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    await prisma.$disconnect();
  }
});
