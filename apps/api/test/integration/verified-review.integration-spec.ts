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

test("only a verified owner can create and revise one review per delivered line", async () => {
  const prisma = createPrismaClient(url);
  const key = randomBytes(32);
  const origin = "https://reviews.example.test";
  const server = createApp(prisma, undefined, { origins: new Map([[origin, "CUSTOMER"]]), key, secureCookies: false }).listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1`;
  async function buyer(verified: boolean) {
    const user = await prisma.user.create({ data: {
      email: `${randomUUID()}@example.test`, kind: "CUSTOMER", status: "ACTIVE", verifiedAt: verified ? new Date() : null,
      passwordHash: "unused", customer: { create: { name: "Review fixture", phone: "+8801700000000", locale: "en", preferences: {} } },
    }, include: { customer: true } });
    const { session } = await createSession(prisma, user.id);
    const access = await signAccessToken(key, user.id, session.id, "CUSTOMER", new Date(Date.now() + 600_000));
    const proof = await fetch(base + "/auth/csrf", { headers: { Origin: origin } });
    const csrf = (await proof.json()).csrfToken;
    const cookies = proof.headers.getSetCookie().map((header) => parseSetCookie(header))
      .map(({ name, value }) => `${name}=${value}`).join("; ");
    return {
      id: user.customer!.id,
      request(path: string, method = "GET", body?: object, retry = randomUUID(), withProof = true) {
        const headers = new Headers({ Origin: origin, Cookie: `shaaj_customer_access=${access}; ${cookies}` });
        if (body) {
          headers.set("Content-Type", "application/json");
          headers.set("Idempotency-Key", retry);
          if (withProof) headers.set("X-CSRF-Token", csrf);
        }
        return fetch(base + path, { method, headers, body: body && JSON.stringify(body) });
      },
    };
  }
  try {
    const owner = await buyer(true);
    const other = await buyer(true);
    const unverified = await buyer(false);
    const suffix = randomUUID();
    const product = await prisma.product.create({ data: {
      slug: `review-${suffix}`, names: {}, details: {}, descriptions: {},
      variants: { create: { sku: `REVIEW-${suffix.toUpperCase()}`, options: {} } },
    }, include: { variants: true } });
    const variantId = product.variants[0].id;
    async function line(customerId: string, status: string, deliveryEvidence = false) {
      const order = await prisma.order.create({ data: { number: randomUUID(), customerId, status,
        lines: { create: { variantId, quantity: 1 } } }, include: { lines: true } });
      const lineId = order.lines[0].id;
      await prisma.shipment.create({ data: {
        orderId: order.id, status, carrier: "Manual",
        deliveredAt: deliveryEvidence ? new Date() : null, lines: { create: { orderLineId: lineId, quantity: 1 } },
      } });
      return lineId;
    }

    const delivered = await line(owner.id, "delivered", true);
    const awaiting = await line(owner.id, "dispatched");
    const unsupported = await line(owner.id, "delivered");
    const unverifiedLine = await line(unverified.id, "delivered", true);
    const payload = { lineId: delivered, stars: 5, body: "Fits as measured" };
    expect((await other.request("/reviews", "POST", payload)).status).toBe(403);
    expect((await unverified.request("/reviews", "POST", { ...payload, lineId: unverifiedLine })).status).toBe(403);
    expect((await owner.request("/reviews", "POST", { ...payload, lineId: awaiting })).status).toBe(409);
    expect((await owner.request("/reviews", "POST", { ...payload, lineId: unsupported })).status).toBe(409);
    expect((await owner.request("/reviews", "POST", { ...payload, stars: 6 })).status).toBe(400);

    const createKey = randomUUID();
    const reviews = await Promise.all([owner.request("/reviews", "POST", payload, createKey), owner.request("/reviews", "POST", payload, createKey)]);
    expect(reviews.map(({ status }) => status)).toEqual([200, 200]);
    const saved = await reviews[0].json();
    expect(await reviews[1].json()).toEqual(saved);
    expect((await owner.request("/reviews", "POST", payload)).status).toBe(409);
    expect(await prisma.review.count({ where: { lineId: delivered } })).toBe(1);
    await prisma.review.update({ where: { id: saved.id }, data: { status: "approved" } });

    const path = `/reviews/${saved.id}`;
    const edit = { stars: 4, body: "Updated fit feedback" };
    const editKey = randomUUID();
    expect((await other.request(path, "PATCH", edit)).status).toBe(404);
    expect((await owner.request(path, "PATCH", edit, editKey, false)).status).toBe(403);
    expect(await (await owner.request(path, "PATCH", edit, editKey)).json()).toEqual(saved);
    expect(await (await owner.request(path, "PATCH", edit, editKey)).json()).toEqual(saved);
    expect((await owner.request(path, "PATCH", { ...edit, stars: 3 }, editKey)).status).toBe(409);
    expect(await prisma.review.findUniqueOrThrow({ where: { id: saved.id } })).toMatchObject({ status: "pending", revision: 2, stars: 4 });
    expect(await (await owner.request("/me/reviews")).json()).toMatchObject({ total: 1, items: [{ id: saved.id, status: "pending", ...edit }] });
    expect(await (await other.request("/me/reviews")).json()).toMatchObject({ total: 0, items: [] });
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    await prisma.$disconnect();
  }
});
