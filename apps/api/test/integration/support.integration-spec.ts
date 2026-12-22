import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { parseSetCookie } from "cookie";
import { expect, test } from "vitest";
import { createApp } from "../../src/app.ts";
import { createPrismaClient } from "../../src/infrastructure/database/prisma.service.ts";
import { createSession } from "../../src/modules/auth/services/session.service.ts";
import { signAccessToken } from "../../src/modules/auth/services/token.service.ts";

const url = process.env.TEST_DATABASE_URL;
if (!url || new URL(url).pathname !== "/shaaj_test") throw new Error("Use the isolated shaaj_test database");

test("customers create and list only their own support tickets", async () => {
  const prisma = createPrismaClient(url);
  const key = randomBytes(32);
  const origin = "https://support.example.test";
  const server = createApp(prisma, undefined, { origins: new Map([[origin, "CUSTOMER"]]), key, secureCookies: false })
    .listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1`;
  const path = "/me/support/tickets";

  async function shopper() {
    const user = await prisma.user.create({ data: { email: `${randomUUID()}@example.test`, passwordHash: "unused",
      kind: "CUSTOMER", status: "ACTIVE", customer: { create: { name: "Fixture", phone: "", locale: "en", preferences: {} } } },
      include: { customer: true } });
    const { session } = await createSession(prisma, user.id);
    const token = await signAccessToken(key, user.id, session.id, "CUSTOMER", new Date(Date.now() + 600_000));
    const csrfResponse = await fetch(base + "/auth/csrf", { headers: { Origin: origin } });
    const { csrfToken } = await csrfResponse.json();
    const cookies = csrfResponse.headers.getSetCookie().map((header) => parseSetCookie(header)).map((cookie) => `${cookie?.name}=${cookie?.value}`);
    cookies.push(`shaaj_customer_access=${token}`);

    function request(target = path, body?: object, retry = randomUUID(), proof = true) {
      const headers = new Headers({ Origin: origin, Cookie: cookies.join("; ") });
      if (body) {
        headers.set("Content-Type", "application/json");
        headers.set("Idempotency-Key", retry);
        if (proof) headers.set("X-CSRF-Token", csrfToken);
      }
      return fetch(base + target, { method: body ? "POST" : "GET", headers, body: body && JSON.stringify(body) });
    }

    return { user, customerId: user.customer!.id, request };
  }

  try {
    const alice = await shopper();
    const bob = await shopper();
    const order = await prisma.order.create({ data: { number: randomUUID(), customerId: alice.customerId, status: "confirmed" } });
    const input = { subject: "  Delivery question  ", body: "  When will this arrive?  ", orderId: order.id };
    expect((await fetch(base + path, { headers: { Origin: origin } })).status).toBe(403);
    expect((await bob.request(path, input)).status).toBe(403);
    expect((await alice.request(path, input, randomUUID(), false)).status).toBe(403);
    expect((await alice.request(path, { ...input, body: " " })).status).toBe(400);
    const retry = randomUUID();
    const writes = await Promise.all([alice.request(path, input, retry), alice.request(path, input, retry)]);
    expect(writes.map((response) => response.status)).toEqual([200, 200]);
    const ticket = await writes[0].json();
    expect(await writes[1].json()).toEqual(ticket);
    expect(await prisma.supportTicket.findUniqueOrThrow({ where: { id: ticket.id }, include: { messages: true } })).toMatchObject({
      customerId: alice.customerId, orderId: order.id, subject: "Delivery question", status: "open",
      messages: [{ authorId: alice.user.id, body: "When will this arrive?" }],
    });
    expect((await alice.request(path, { ...input, body: "Changed" }, retry)).status).toBe(409);
    expect((await bob.request(path, { subject: "Sizing", body: "Is this true to size?" }, retry)).status).toBe(200);
    expect(await (await alice.request(`${path}?status=open&page=1&limit=1`)).json()).toEqual({
      items: [{ id: ticket.id, subject: "Delivery question", status: "open" }], page: 1, limit: 1, total: 1,
    });
    expect(await (await alice.request(`${path}?status=closed`)).json()).toMatchObject({ items: [], total: 0 });
    expect(await (await bob.request()).json()).toMatchObject({ items: [{ subject: "Sizing" }], total: 1 });
    expect((await alice.request(`${path}?limit=101`)).status).toBe(400);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    await prisma.$disconnect();
  }
});
