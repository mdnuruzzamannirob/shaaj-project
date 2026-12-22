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

test("support ticket creation, conversations and replies enforce ownership and assignment", async () => {
  const prisma = createPrismaClient(url);
  const key = randomBytes(32);
  const origin = "https://support.example.test";
  const staffOrigin = "https://support-admin.example.test";
  const server = createApp(prisma, undefined, { origins: new Map([[origin, "CUSTOMER"], [staffOrigin, "STAFF"]]), key, secureCookies: false })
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

  async function agent(codes: string[]) {
    const grants = await Promise.all(codes.map((code) => prisma.permission.upsert({
      where: { code }, create: { code, description: code }, update: {},
    })));
    const role = await prisma.role.create({ data: { name: randomUUID(),
      permissions: { create: grants.map(({ id }) => ({ permissionId: id })) } } });
    const user = await prisma.user.create({ data: { email: `${randomUUID()}@example.test`, passwordHash: "unused",
      kind: "STAFF", status: "ACTIVE", roles: { create: { roleId: role.id } } } });
    const { session } = await createSession(prisma, user.id);
    const token = await signAccessToken(key, user.id, session.id, "STAFF", new Date(Date.now() + 600_000));
    const proof = await fetch(base + "/auth/csrf", { headers: { Origin: staffOrigin } });
    const { csrfToken } = await proof.json();
    const cookies = proof.headers.getSetCookie().map((header) => parseSetCookie(header)).map((cookie) => `${cookie?.name}=${cookie?.value}`);
    cookies.push(`shaaj_staff_access=${token}`);

    function request(target: string, body?: object, retry = randomUUID(), method = body ? "POST" : "GET") {
      const headers = new Headers({ Origin: staffOrigin, Cookie: cookies.join("; ") });
      if (body) {
        headers.set("Content-Type", "application/json");
        headers.set("Idempotency-Key", retry);
        headers.set("X-CSRF-Token", csrfToken);
      }
      return fetch(base + target, { method, headers, body: body && JSON.stringify(body) });
    }
    return { user, request };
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
    const ownDetail = `${path}/${ticket.id}`;
    expect((await bob.request(ownDetail)).status).toBe(404);
    expect((await bob.request(`${ownDetail}/messages`, { body: "Unauthorized" })).status).toBe(404);
    const customerReply = await alice.request(`${ownDetail}/messages`, { body: "Thanks for checking." });
    expect(customerReply.status).toBe(200);
    const assigned = await agent(["support.read", "support.reply"]);
    const otherAgent = await agent(["support.read", "support.reply"]);
    const reader = await agent(["support.read"]);
    const queue = "/admin/support/tickets";
    const staffDetail = `${queue}/${ticket.id}`;
    expect((await reader.request(staffDetail)).status).toBe(200);
    expect((await reader.request(`${staffDetail}/messages`, { body: "No reply grant" })).status).toBe(403);
    const assignOnly = await agent(["support.assign"]);
    const supervisor = await agent(["support.assign", "support.status"]);
    const patch = (body: object, retry = randomUUID()) => supervisor.request(staffDetail, body, retry, "PATCH");
    expect((await reader.request(staffDetail, { assigneeId: assigned.user.id }, randomUUID(), "PATCH")).status).toBe(403);
    expect((await assignOnly.request(staffDetail, { status: "in_progress" }, randomUUID(), "PATCH")).status).toBe(403);
    expect((await patch({ assigneeId: alice.user.id })).status).toBe(409);
    expect((await patch({ status: "closed" })).status).toBe(409);
    const assignment = await assignOnly.request(staffDetail, { assigneeId: assigned.user.id }, randomUUID(), "PATCH");
    expect(assignment.status).toBe(200);
    expect(await assignment.json()).toEqual({ id: ticket.id, status: "open" });
    expect((await otherAgent.request(staffDetail)).status).toBe(404);
    expect((await otherAgent.request(`${staffDetail}/messages`, { body: "Not assigned" })).status).toBe(404);
    expect(await (await otherAgent.request(`${queue}?assigneeId=${assigned.user.id}`)).json())
      .toMatchObject({ items: [], total: 0 });
    expect(await (await assigned.request(`${queue}?q=delivery&assigneeId=${assigned.user.id}`)).json())
      .toMatchObject({ items: [{ id: ticket.id, assigneeId: assigned.user.id }], total: 1 });

    const replyKey = randomUUID();
    const message = { body: "Your parcel is on the way." };
    const replies = await Promise.all([assigned.request(`${staffDetail}/messages`, message, replyKey),
      assigned.request(`${staffDetail}/messages`, message, replyKey)]);
    expect(replies.map((response) => response.status)).toEqual([200, 200]);
    const reply = await replies[0].json();
    expect(await replies[1].json()).toEqual(reply);
    expect(await prisma.audit.count({ where: {
      actorId: assigned.user.id, action: "support.reply", target: `support-tickets/${ticket.id}`,
    } })).toBe(1);
    expect(await prisma.notification.findMany({ where: { userId: alice.user.id, eventKey: { endsWith: reply.id } },
      select: { channel: true, message: true } })).toEqual([{ channel: "in_app", message: "SHAAJ support replied to your ticket." }]);
    expect((await assigned.request(`${staffDetail}/messages`, { body: "Different" }, replyKey)).status).toBe(409);
    expect(await (await alice.request(ownDetail)).json()).toMatchObject({ messages: [
      { body: "When will this arrive?", author: "customer" },
      { body: "Thanks for checking.", author: "customer" },
      { id: reply.id, body: message.body, author: "staff" },
    ] });
    const resolveKey = randomUUID();
    const resolutions = await Promise.all([patch({ status: "resolved" }, resolveKey), patch({ status: "resolved" }, resolveKey)]);
    expect(resolutions.map((response) => response.status)).toEqual([200, 200]);
    expect(await resolutions[0].json()).toEqual({ id: ticket.id, status: "resolved" });
    expect((await patch({ status: "in_progress" }, resolveKey)).status).toBe(409);
    expect(await prisma.notification.count({ where: { userId: alice.user.id, eventKey: { contains: `support.status:${ticket.id}:` },
      message: "SHAAJ support resolved your ticket." } })).toBe(1);
    expect((await patch({ status: "closed" })).status).toBe(200);
    expect(await prisma.supportTicket.findUniqueOrThrow({ where: { id: ticket.id } })).toMatchObject({
      status: "closed", closedAt: expect.any(Date),
    });
    expect((await alice.request(`${ownDetail}/messages`, { body: "Closed" })).status).toBe(409);
    expect((await assigned.request(`${staffDetail}/messages`, { body: "Closed" })).status).toBe(409);
    expect((await patch({ assigneeId: otherAgent.user.id })).status).toBe(409);
    expect((await patch({ status: "open", assigneeId: otherAgent.user.id })).status).toBe(200);
    expect(await prisma.supportTicket.findUniqueOrThrow({ where: { id: ticket.id } })).toMatchObject({
      status: "open", assignedTo: otherAgent.user.id, closedAt: null,
    });
    expect(await prisma.audit.findMany({
      where: { target: `support-tickets/${ticket.id}`, actorId: supervisor.user.id }, select: { action: true },
    })).toEqual(expect.arrayContaining([{ action: "support.status" }, { action: "support.assign" }]));
    expect((await assigned.request(`${staffDetail}/messages`, message, replyKey)).status).toBe(404);

  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    await prisma.$disconnect();
  }
});
