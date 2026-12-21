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

test("owned return claims consume only eligible delivered units across concurrent requests", async () => {
  const prisma = createPrismaClient(url);
  const key = randomBytes(32);
  const origin = "https://returns.example.test";
  const suffix = randomUUID();
  const product = await prisma.product.create({ data: {
    slug: `return-${suffix}`, names: {}, details: {}, descriptions: {},
    variants: { create: [{ sku: `RETURN-${suffix.toUpperCase()}`, options: { size: "S" } }, { sku: `EXCLUDED-${suffix.toUpperCase()}`, options: { size: "M" } }] },
  }, include: { variants: true } });
  const variant = product.variants.find(({ sku }) => sku.startsWith("RETURN-"))!;
  const excluded = product.variants.find(({ sku }) => sku.startsWith("EXCLUDED-"))!;
  const originalDays = process.env.RETURN_WINDOW_DAYS;
  const originalExclusions = process.env.RETURN_EXCLUDED_VARIANT_IDS;
  process.env.RETURN_WINDOW_DAYS = "7";
  process.env.RETURN_EXCLUDED_VARIANT_IDS = excluded.id;
  const server = createApp(prisma, undefined, { origins: new Map([[origin, "CUSTOMER"]]), key, secureCookies: false }).listen(0, "127.0.0.1");
  if (originalDays === undefined) delete process.env.RETURN_WINDOW_DAYS;
  else process.env.RETURN_WINDOW_DAYS = originalDays;
  if (originalExclusions === undefined) delete process.env.RETURN_EXCLUDED_VARIANT_IDS;
  else process.env.RETURN_EXCLUDED_VARIANT_IDS = originalExclusions;
  await once(server, "listening");
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1`;
  async function buyer() {
    const user = await prisma.user.create({ data: {
      email: `${randomUUID()}@example.test`, kind: "CUSTOMER", status: "ACTIVE", verifiedAt: new Date(), passwordHash: "unused",
      customer: { create: { name: "Buyer", phone: "+8801700000000", locale: "en", preferences: {} } },
    }, include: { customer: true } });
    const { session } = await createSession(prisma, user.id);
    const access = await signAccessToken(key, user.id, session.id, "CUSTOMER", new Date(Date.now() + 600_000));
    const csrfResponse = await fetch(base + "/auth/csrf", { headers: { Origin: origin } });
    const csrf = (await csrfResponse.json()).csrfToken;
    const cookies = csrfResponse.headers.getSetCookie().map((header) => parseSetCookie(header))
      .map((cookie) => `${cookie.name}=${cookie.value}`).join("; ");
    return {
      id: user.customer!.id,
      request(path: string, body?: object, retry = randomUUID(), proof = true) {
        const headers = new Headers({ Origin: origin, Cookie: `shaaj_customer_access=${access}; ${cookies}` });
        if (body) {
          headers.set("Content-Type", "application/json");
          headers.set("Idempotency-Key", retry);
          if (proof) headers.set("X-CSRF-Token", csrf);
        }
        return fetch(base + path, { method: body ? "POST" : "GET", headers, body: body && JSON.stringify(body) });
      },
    };
  }
  try {
    const owner = await buyer();
    const other = await buyer();
    const day = 86_400_000;
    const order = await prisma.order.create({ data: { number: randomUUID(), status: "partially_returned", customerId: owner.id,
      lines: { create: [{ variantId: variant.id, quantity: 5 }, { variantId: excluded.id, quantity: 1 }] } }, include: { lines: true } });
    const line = order.lines.find(({ variantId }) => variantId === variant.id)!;
    const excludedLine = order.lines.find(({ variantId }) => variantId === excluded.id)!;
    for (const [status, age, quantity] of [["delivered", 8, 1], ["delivered", 2, 2], ["delivered", 1, 1], ["returned", 1, 1]] as const) {
      await prisma.shipment.create({ data: { orderId: order.id, carrier: "Manual", status,
        deliveredAt: new Date(Date.now() - age * day), lines: { create: { orderLineId: line.id, quantity } } } });
    }
    await prisma.shipment.create({ data: { orderId: order.id, carrier: "Manual", status: "delivered", deliveredAt: new Date(),
      lines: { create: { orderLineId: excludedLine.id, quantity: 1 } } } });
    const create = "/returns";
    const eligibility = `${create}/eligibility/${line.id}`;
    const input = { lineId: line.id, reason: "Wrong size", quantity: 2 };
    expect((await other.request(eligibility)).status).toBe(403);
    expect((await other.request(create, input)).status).toBe(403);
    expect((await owner.request(create, input, randomUUID(), false)).status).toBe(403);
    expect(await (await owner.request(eligibility)).json()).toEqual({ lineId: line.id, claimableQuantity: 3 });
    expect(await (await owner.request(`${create}/eligibility/${excludedLine.id}`)).json()).toMatchObject({ claimableQuantity: 0 });
    expect((await owner.request(create, { ...input, lineId: excludedLine.id, quantity: 1 })).status).toBe(409);
    const retry = randomUUID();
    const competing = await Promise.all([owner.request(create, input, retry), owner.request(create, input)]);
    expect(competing.map(({ status }) => status).sort()).toEqual([200, 409]);
    if (competing[0].status === 200) {
      const created = await competing[0].json();
      expect(await (await owner.request(create, input, retry)).json()).toEqual(created);
      expect((await owner.request(create, { ...input, reason: "Changed reason" }, retry)).status).toBe(409);
    }
    const claim = await prisma.returnClaim.findFirstOrThrow({ where: { lineId: line.id }, include: { allocations: true } });
    expect(claim.allocations).toEqual([{ returnId: claim.id, shipmentId: expect.any(String), quantity: 2 }]);
    expect(await (await owner.request(eligibility)).json()).toMatchObject({ claimableQuantity: 1 });
    await prisma.returnClaim.update({ where: { id: claim.id }, data: { status: "rejected" } });
    expect(await (await owner.request(eligibility)).json()).toMatchObject({ claimableQuantity: 3 });
    const stable = randomUUID();
    const both = await Promise.all([owner.request(create, input, stable), owner.request(create, input, stable)]);
    expect(both.map(({ status }) => status)).toEqual([200, 200]);
    expect(await both[0].json()).toEqual(await both[1].json());
    expect((await owner.request(create, { ...input, quantity: 1 }, stable)).status).toBe(409);

    const active = await prisma.returnClaim.findFirstOrThrow({
      where: { lineId: line.id, status: "requested" }, include: { allocations: true },
    });
    await prisma.shipment.update({
      where: { id: active.allocations[0].shipmentId }, data: { deliveredAt: new Date(Date.now() - 8 * day) },
    });
    expect(await (await owner.request(eligibility)).json()).toMatchObject({ claimableQuantity: 1 });

    const legacy = await prisma.order.create({ data: { number: randomUUID(), status: "delivered", customerId: owner.id,
      lines: { create: { variantId: variant.id, quantity: 1 } }, events: { create: { status: "delivered", reason: "Imported verified delivery" } } },
      include: { lines: true } });
    await prisma.shipment.create({ data: { orderId: legacy.id, carrier: "Manual", status: "delivered",
      lines: { create: { orderLineId: legacy.lines[0].id, quantity: 1 } } } });
    expect(await (await owner.request(`${create}/eligibility/${legacy.lines[0].id}`)).json()).toMatchObject({ claimableQuantity: 1 });
    await prisma.orderEvent.deleteMany({ where: { orderId: legacy.id } });
    expect(await (await owner.request(`${create}/eligibility/${legacy.lines[0].id}`)).json()).toMatchObject({ claimableQuantity: 0 });
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    await prisma.$disconnect();
  }
});
