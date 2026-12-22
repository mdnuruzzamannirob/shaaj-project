import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { parseSetCookie } from "cookie";
import { SignJWT } from "jose";
import { expect, test } from "vitest";
import { createApp } from "../../src/app.ts";
import { createPrismaClient } from "../../src/infrastructure/database/prisma.service.ts";
import { createSession } from "../../src/modules/auth/services/session.service.ts";
import { signAccessToken } from "../../src/modules/auth/services/token.service.ts";

const databaseUrl = process.env.TEST_DATABASE_URL;
if (!databaseUrl || new URL(databaseUrl).pathname !== "/shaaj_test") throw new Error("Use the isolated shaaj_test database");

test("verified privacy requests and scoped export enforce review, fresh login and owner isolation", async () => {
  const prisma = createPrismaClient(databaseUrl);
  const key = randomBytes(32);
  const customerOrigin = "https://privacy.example.test";
  const staffOrigin = "https://privacy-admin.example.test";
  const server = createApp(prisma, undefined, {
    origins: new Map([[customerOrigin, "CUSTOMER"], [staffOrigin, "STAFF"]]), key, secureCookies: false,
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const path = "/api/v1/me/privacy/data-requests";
  const queue = "/api/v1/admin/privacy-requests";

  async function authenticate(userId: string, kind: "CUSTOMER" | "STAFF") {
    const { session } = await createSession(prisma, userId);
    const token = await signAccessToken(key, userId, session.id, kind, new Date(Date.now() + 900_000));
    const origin = kind === "CUSTOMER" ? customerOrigin : staffOrigin;
    const csrfResponse = await fetch(base + "/api/v1/auth/csrf", { headers: { Origin: origin } });
    const { csrfToken } = await csrfResponse.json();
    const cookies = csrfResponse.headers.getSetCookie().map((header) => parseSetCookie(header)).map((cookie) => `${cookie?.name}=${cookie?.value}`);
    cookies.push(`shaaj_${kind.toLowerCase()}_access=${token}`);
    return {
      session,
      request(target: string, body?: object, retry = randomUUID(), csrf = true) {
        const headers = new Headers({ Origin: origin, Cookie: cookies.join("; ") });
        if (body) {
          headers.set("Content-Type", "application/json");
          headers.set("Idempotency-Key", retry);
          if (csrf) headers.set("X-CSRF-Token", csrfToken);
        }
        return fetch(base + target, { headers, method: body ? "POST" : "GET", body: body && JSON.stringify(body) });
      },
    };
  }

  async function customer(name: string, verified = true) {
    const user = await prisma.user.create({
      data: { email: `${randomUUID()}@example.test`, passwordHash: "must-never-export", kind: "CUSTOMER",
        status: "ACTIVE", verifiedAt: verified ? new Date() : null,
        customer: { create: { name, phone: "01700000000", locale: "en", preferences: {} } } },
      include: { customer: true },
    });
    return { user, customerId: user.customer!.id, ...await authenticate(user.id, "CUSTOMER") };
  }

  async function staff(codes: string[]) {
    const grants = await Promise.all(codes.map((code) => prisma.permission.upsert({
      where: { code }, update: {}, create: { code, description: code },
    })));
    const role = await prisma.role.create({ data: {
      name: randomUUID(), permissions: { create: grants.map(({ id }) => ({ permissionId: id })) },
    } });
    const user = await prisma.user.create({ data: { email: `${randomUUID()}@example.test`, passwordHash: "unused",
      kind: "STAFF", status: "ACTIVE", roles: { create: { roleId: role.id } } } });
    return { user, ...await authenticate(user.id, "STAFF") };
  }

  try {
    const alice = await customer("Alice");
    const bob = await customer("Bob");
    const unverified = await customer("Unverified", false);
    const reviewer = await staff(["privacy.review", "privacy.resolve"]);
    const reader = await staff(["privacy.review"]);
    const access = { kind: "access" };
    expect((await unverified.request(path, access)).status).toBe(403);
    expect((await alice.request(path, access, randomUUID(), false)).status).toBe(403);
    const preflight = await fetch(base + path, { method: "OPTIONS", headers: { Origin: customerOrigin } });
    expect(preflight.headers.get("access-control-allow-headers")).toContain("Idempotency-Key");

    const keyForRequest = randomUUID();
    const submissions = await Promise.all([alice.request(path, access, keyForRequest), alice.request(path, access, keyForRequest)]);
    expect(submissions.map((response) => response.status)).toEqual([200, 200]);
    const pending = await submissions[0].json();
    expect(await submissions[1].json()).toEqual(pending);
    expect(await (await alice.request(path)).json()).toMatchObject({ items: [{ ...pending, kind: "access" }] });
    expect(await (await bob.request(path)).json()).toMatchObject({ items: [] });
    expect((await alice.request(path, access)).status).toBe(409);
    expect((await alice.request(path, { kind: "deletion" }, keyForRequest)).status).toBe(409);
    expect((await alice.request(`${path}/${pending.id}/download`)).status).toBe(404);

    expect((await bob.request(queue)).status).toBe(403);
    expect(await (await reader.request(queue + "?status=pending")).json()).toMatchObject({
      items: expect.arrayContaining([expect.objectContaining({ id: pending.id, status: "pending" })]),
    });
    const resolutionPath = `${queue}/${pending.id}/actions`;
    const approve = { action: "approve", reason: "Identity confirmed" };
    expect((await reader.request(resolutionPath, approve)).status).toBe(403);
    expect((await reviewer.request(resolutionPath, approve, randomUUID(), false)).status).toBe(403);
    const keyForReview = randomUUID();
    const resolutions = await Promise.all([
      reviewer.request(resolutionPath, approve, keyForReview), reviewer.request(resolutionPath, approve, keyForReview),
    ]);
    expect(resolutions.map((response) => response.status)).toEqual([200, 200]);
    expect(await resolutions[0].json()).toEqual({ id: pending.id, status: "completed" });
    expect((await reviewer.request(resolutionPath, { ...approve, reason: "Changed" }, keyForReview)).status).toBe(409);
    expect(await prisma.audit.count({ where: { action: "privacy.access-approve", target: `privacy-requests/${pending.id}` } })).toBe(1);

    const ownOrder = await prisma.order.create({ data: {
      number: randomUUID(), customerId: alice.customerId, status: "confirmed", total: 9007199254740993n,
      address: { recipient: "third-party-full-name" },
    } });
    const otherOrder = await prisma.order.create({ data: {
      number: randomUUID(), customerId: bob.customerId, status: "confirmed",
    } });
    await prisma.supportTicket.create({ data: { subject: "Size question", customerId: alice.customerId,
      messages: { create: [{ authorId: alice.user.id, body: "What is the size?" },
        { authorId: reviewer.user.id, body: "staff-text-excluded" }] },
    } });

    const issue = `${path}/${pending.id}/download`;
    expect((await bob.request(issue)).status).toBe(404);
    const link = await (await alice.request(issue)).json();
    expect(new Date(link.expiresAt).getTime()).toBeGreaterThan(Date.now());
    expect((await bob.request(link.url)).status).toBe(404);
    const differentSession = await authenticate(alice.user.id, "CUSTOMER");
    expect((await differentSession.request(link.url)).status).toBe(404);
    const attachment = await alice.request(link.url);
    expect(attachment.headers.get("cache-control")).toBe("no-store");
    expect(attachment.headers.get("content-disposition")).toContain("attachment");
    const content = await attachment.text();
    expect(JSON.parse(content)).toMatchObject({ version: 1, data: {
      name: "Alice", orders: [{ number: ownOrder.number, total: "9007199254740993" }],
      supportTickets: [{ messages: [{ body: "What is the size?" }] }],
    } });
    expect(content).not.toContain(otherOrder.number);
    expect(content).not.toContain("third-party-full-name");
    expect(content).not.toContain("staff-text-excluded");
    expect(content).not.toContain("must-never-export");

    const expired = await new SignJWT({ requestId: pending.id, sessionId: alice.session.id })
      .setProtectedHeader({ alg: "HS256" }).setAudience("shaaj-privacy-export").setSubject(alice.user.id)
      .setExpirationTime(Math.floor(Date.now() / 1000) - 1).sign(key);
    expect((await alice.request(`${path}/${pending.id}/export?proof=${expired}`)).status).toBe(404);
    await prisma.session.update({ where: { id: alice.session.id }, data: { createdAt: new Date(Date.now() - 11 * 60_000) } });
    expect((await alice.request(issue)).status).toBe(403);
    expect((await alice.request(link.url)).status).toBe(403);
    expect((await differentSession.request(issue)).status).toBe(200);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    await prisma.$disconnect();
  }
});
