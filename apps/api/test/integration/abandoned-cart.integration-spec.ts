import { createHash, randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { expect, test } from "vitest";
import { createApp } from "../../src/app.ts";
import { createPrismaClient } from "../../src/infrastructure/database/prisma.service.ts";
import { createSession } from "../../src/modules/auth/services/session.service.ts";
import { loadCartInactivityPolicy } from "../../src/config/cart-recovery.config.ts";
import { recordPreference } from "../../src/modules/privacy/services/consent.service.ts";
import { processCartReminder } from "../../src/modules/cart/services/cart-reminder.service.ts";
import { processInactiveCarts } from "../../src/modules/cart/processors/abandoned-cart.processor.ts";
import { saveCartItem } from "../../src/modules/cart/cart.service.ts";
import { guestProofHash, mergeGuestCartTx } from "../../src/modules/cart/cart-merge.service.ts";
import { recordPlacedOrder } from "../../src/modules/orders/repositories/orders.repository.ts";
import { signAccessToken } from "../../src/modules/auth/services/token.service.ts";

const url = process.env.TEST_DATABASE_URL;
if (!url || new URL(url).pathname !== "/shaaj_test") throw new Error("Use the isolated shaaj_test database");

test("inactive carts are detected once per activity window and lifecycle changes stay transactional", async () => {
  const prisma = createPrismaClient(url);
  const key = randomBytes(32);
  const origin = "https://recovery.example.test";
  const customerOrigin = "https://store.example.test";
  const server = createApp(prisma, undefined, {
    origins: new Map([[origin, "STAFF"], [customerOrigin, "CUSTOMER"]]), key, secureCookies: false,
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1`;
  const cookies = new Map<string, string>();
  let csrf: string | undefined;
  async function request(path: string, method = "GET", body?: object, retry?: string) {
    const headers = new Headers({ Origin: origin, Cookie: [...cookies].map(([name, value]) => `${name}=${value}`).join("; ") });
    if (csrf) headers.set("X-CSRF-Token", csrf);
    if (body) headers.set("Content-Type", "application/json");
    if (retry) headers.set("Idempotency-Key", retry);
    return fetch(base + path, { method, headers, body: body && JSON.stringify(body) });
  }
  try {
    expect(loadCartInactivityPolicy({})).toBeUndefined();
    expect(loadCartInactivityPolicy({ CART_INACTIVITY_SECONDS: "" })).toBeUndefined();
    for (const value of ["0", "59", "2592001", "abc"]) expect(() => loadCartInactivityPolicy({ CART_INACTIVITY_SECONDS: value })).toThrow();
    const policy = loadCartInactivityPolicy({ CART_INACTIVITY_SECONDS: "60" })!;
    const at = new Date();
    const old = new Date(at.getTime() - 60_000);
    const suffix = randomUUID();
    const media = await prisma.media.create({ data: { objectKey: suffix, mime: "image/webp", bytes: 1, altText: "Fixture", variants: [] } });
    const product = await prisma.product.create({ data: { slug: `inactive-${suffix}`, names: { en: "Fixture" }, descriptions: {}, details: {},
      status: "published", publishedAt: new Date(), media: { create: { mediaId: media.id, position: 1 } },
      variants: { create: { sku: `INACTIVE-${suffix.toUpperCase()}`, options: {}, price: { create: { regular: 1000n } } } } }, include: { variants: true } });
    const variantId = product.variants[0].id;
    const user = await prisma.user.create({ data: { email: `${randomUUID()}@example.test`, passwordHash: "unused", kind: "CUSTOMER", status: "ACTIVE", verifiedAt: new Date(),
      customer: { create: { name: "Customer fixture", phone: "+8801700000000", locale: "en", preferences: {} } } }, include: { customer: true } });
    const customerId = user.customer!.id;
    const owned = await prisma.cart.create({ data: { customerId, status: "open", lastActivityAt: old, lines: { create: { variantId, quantity: 1 } } } });
    async function guest(status = "open", activity = old, withLines = true, expired = false, proof = randomBytes(32).toString("base64url")) {
      return prisma.cart.create({ data: { guestHash: guestProofHash(proof), guestExpiresAt: new Date(at.getTime() + (expired ? -1 : 86_400_000)), status,
        lastActivityAt: activity, ...(withLines ? { lines: { create: { variantId, quantity: 1 } } } : {}) } });
    }
    const anonymous = await guest();
    const recent = await guest("open", new Date(old.getTime() + 1));
    const empty = await guest("open", old, false);
    const converted = await guest("converted");
    const expired = await guest("open", old, true, true);
    await Promise.all([processInactiveCarts(prisma, policy, at), processInactiveCarts(prisma, policy, at)]);
    expect(await prisma.abandonedCart.count({ where: { cartId: { in: [owned.id, anonymous.id] }, status: "detected" } })).toBe(2);
    for (const cart of [recent, empty, converted, expired]) expect(await prisma.abandonedCart.count({ where: { cartId: cart.id } })).toBe(0);
    await processInactiveCarts(prisma, policy, at);
    expect(await prisma.abandonedCart.count({ where: { cartId: owned.id } })).toBe(1);
    expect(await prisma.reservation.count({ where: { stock: { variantId } } })).toBe(0);
    await saveCartItem(prisma, { customerId }, false, variantId, 2);
    expect((await prisma.abandonedCart.findFirstOrThrow({ where: { cartId: owned.id } })).status).toBe("resumed");
    const later = new Date(at.getTime() + 3_600_000);
    await processInactiveCarts(prisma, policy, later);
    expect(await prisma.abandonedCart.count({ where: { cartId: owned.id } })).toBe(2);
    const latest = await prisma.abandonedCart.findFirstOrThrow({ where: { cartId: owned.id, status: "detected" } });
    expect(latest).toMatchObject({ reminderState: "not_queued", remindedAt: null, recoveryDigest: null });
    await prisma.cart.update({ where: { id: anonymous.id }, data: { guestExpiresAt: new Date(at.getTime() - 1) } });
    await processInactiveCarts(prisma, policy, later);
    expect((await prisma.abandonedCart.findFirstOrThrow({ where: { cartId: anonymous.id } })).status).toBe("expired");
    const proof = randomBytes(32).toString("base64url");
    const merging = await guest("open", old, true, false, proof);
    await processInactiveCarts(prisma, policy, at);
    await prisma.$transaction((tx) => mergeGuestCartTx(tx, customerId, proof));
    expect((await prisma.abandonedCart.findFirstOrThrow({ where: { cartId: merging.id } })).status).toBe("merged");
    expect((await prisma.abandonedCart.findUniqueOrThrow({ where: { id: latest.id } })).status).toBe("resumed");
    await processInactiveCarts(prisma, policy, later);
    const order = await prisma.order.create({ data: { number: randomUUID(), status: "confirmed" } });
    const rollback = new Error("Rollback fixture");
    await expect(prisma.$transaction(async (tx) => { await recordPlacedOrder(tx, order.id, owned.id, null, "confirmed"); throw rollback; })).rejects.toThrow("Rollback fixture");
    expect((await prisma.cart.findUniqueOrThrow({ where: { id: owned.id } })).status).toBe("open");
    expect(await prisma.abandonedCart.count({ where: { cartId: owned.id, status: "detected" } })).toBe(1);
    await prisma.$transaction((tx) => recordPlacedOrder(tx, order.id, owned.id, null, "confirmed"));
    expect(await prisma.abandonedCart.count({ where: { cartId: owned.id, status: "converted" } })).toBe(1);

    const permission = await prisma.permission.upsert({ where: { code: "cart.recovery.read" }, update: {}, create: { code: "cart.recovery.read", description: "Read inactive baskets" } });
    const role = await prisma.role.create({ data: { name: randomUUID(), permissions: { create: { permissionId: permission.id } } } });
    const operator = await prisma.user.create({ data: { email: `${randomUUID()}@example.test`, passwordHash: "unused", kind: "STAFF", status: "ACTIVE",
      roles: { create: { roleId: role.id } } } });
    const { session } = await createSession(prisma, operator.id);
    cookies.set("shaaj_staff_access", await signAccessToken(key, operator.id, session.id, "STAFF", new Date(Date.now() + 600_000)));
    const result = await request("/admin/abandoned-carts?limit=100");
    expect(result.status).toBe(200);
    const body = await result.json();
    expect(body.items.some((item: { cartId: string }) => item.cartId === owned.id)).toBe(false);
    expect(body.items).toEqual(expect.arrayContaining([expect.objectContaining({ cartId: merging.id, status: "merged", reminderEligible: false, reminderState: "not_queued" })]));
    const text = JSON.stringify(body);
    for (const sensitive of ["guestHash", "recoveryDigest", "customerId", "@example.test", "+8801700000000"]) expect(text).not.toContain(sensitive);
    expect((await request("/admin/abandoned-carts?from=2027-01-01T00:00:00Z&to=2026-01-01T00:00:00Z")).status).toBe(400);
    expect(await prisma.outbox.count({ where: { kind: { startsWith: "cart" } } })).toBe(0);
    const oldPolicy = await prisma.setting.findUnique({ where: { key: "privacy-policy" } });
    const version = `reminder-${randomUUID()}`;
    const policyFields = { public: true, value: { version, en: "Reminder fixture", bn: "সম্মতির উদাহরণ" } };
    await prisma.privacyPolicyVersion.create({ data: { version, contentHash: version } });
    await prisma.setting.upsert({ where: { key: "privacy-policy" }, create: { key: "privacy-policy", ...policyFields }, update: policyFields });
    try {
      const sendGrant = await prisma.permission.upsert({ where: { code: "cart.recovery.send" }, update: {},
        create: { code: "cart.recovery.send", description: "Queue reminders" } });
      const inactivity = new Date(Date.now() - 25 * 3_600_000);
      async function reminderEpisode(target: string) {
        const cart = await prisma.cart.create({ data: { customerId: target, status: "open", lastActivityAt: inactivity,
          lines: { create: { variantId, quantity: 1 } } } });
        return prisma.abandonedCart.create({ data: { cartId: cart.id, activityAt: inactivity, detectedAt: new Date(), status: "detected" } });
      }
      const first = await reminderEpisode(customerId);
      const reminderPath = (id: string) => `/admin/abandoned-carts/${id}/remind`;
      expect((await request(reminderPath(first.id), "POST", undefined, randomUUID())).status).toBe(403);
      await prisma.rolePermission.create({ data: { roleId: role.id, permissionId: sendGrant.id } });
      expect((await request(reminderPath(first.id), "POST", undefined, randomUUID())).status).toBe(403);

      const proofResponse = await request("/auth/csrf");
      csrf = (await proofResponse.json()).csrfToken;
      for (const header of proofResponse.headers.getSetCookie()) {
        const [pair] = header.split(";");
        const split = pair.indexOf("=");
        cookies.set(pair.slice(0, split), pair.slice(split + 1));
      }
      expect((await request(reminderPath(first.id), "POST", undefined, randomUUID())).status).toBe(409);
      await recordPreference(prisma, user.id, "cart_recovery", { policyVersion: version, granted: true });
      const retry = randomUUID();
      const replays = await Promise.all([request(reminderPath(first.id), "POST", undefined, retry),
        request(reminderPath(first.id), "POST", undefined, retry)]);
      expect(replays.map((response) => response.status)).toEqual([200, 200]);
      expect((await request(reminderPath(first.id), "POST", undefined, randomUUID())).status).toBe(409);

      const messages: { to: string; text: string }[] = [];
      const send = async (to: string, text: string) => { messages.push({ to, text }); };
      const webOrigin = new URL(customerOrigin);
      await recordPreference(prisma, user.id, "cart_recovery", { policyVersion: version, granted: false });
      await processCartReminder(prisma, webOrigin, send);
      expect(messages).toEqual([]);
      expect(await prisma.abandonedCart.findUniqueOrThrow({ where: { id: first.id } }))
        .toMatchObject({ reminderState: "suppressed", recoveryDigest: null });

      await prisma.cart.update({ where: { id: first.cartId }, data: { status: "converted" } });
      await recordPreference(prisma, user.id, "cart_recovery", { policyVersion: version, granted: true });
      const second = await reminderEpisode(customerId);
      expect((await request(reminderPath(second.id), "POST", undefined, randomUUID())).status).toBe(409);
      await prisma.abandonedCart.update({ where: { id: first.id }, data: { reminderQueuedAt: new Date(Date.now() - 8 * 86_400_000) } });
      expect((await request(reminderPath(second.id), "POST", undefined, randomUUID())).status).toBe(200);
      await Promise.all([processCartReminder(prisma, webOrigin, send), processCartReminder(prisma, webOrigin, send)]);
      expect(messages).toHaveLength(1);
      expect(messages[0].to).toBe(user.email);
      const link = new URL(messages[0].text.match(/https:\/\/\S+$/)![0]);
      expect(link.pathname).toBe("/en/cart/recover");
      expect(link.search).toBe("");
      const token = new URLSearchParams(link.hash.slice(1)).get("token")!;
      expect(await prisma.abandonedCart.findUniqueOrThrow({ where: { id: second.id } })).toMatchObject({
        reminderState: "sent", recoveryDigest: createHash("sha256").update(token).digest("hex"),
        expiresAt: expect.any(Date), remindedAt: expect.any(Date),
      });
      const shopperProof = await fetch(base + "/auth/csrf", { headers: { Origin: customerOrigin } });
      const shopperCsrf = (await shopperProof.json()).csrfToken;
      const shopperCookie = shopperProof.headers.getSetCookie().map((header) => header.split(";")[0]).join("; ");
      const shopperSession = await createSession(prisma, user.id);
      const access = await signAccessToken(key, user.id, shopperSession.session.id, "CUSTOMER", new Date(Date.now() + 600_000));
      function redeem(retry: string, proof = token, authorization = access) {
        return fetch(base + "/cart/recover", { method: "POST", headers: {
          Origin: customerOrigin, Cookie: [shopperCookie, authorization && `shaaj_customer_access=${authorization}`].filter(Boolean).join("; "),
          "Content-Type": "application/json", "X-CSRF-Token": shopperCsrf, "Idempotency-Key": retry,
        }, body: JSON.stringify({ token: proof }) });
      }
      expect((await redeem(randomUUID(), token, "")).status).toBe(403);
      expect((await redeem(randomUUID(), "malformed")).status).toBe(400);
      const otherUser = await prisma.user.create({ data: {
        email: `${randomUUID()}@example.test`, passwordHash: "unused", status: "ACTIVE", kind: "CUSTOMER",
        customer: { create: { name: "Other shopper", phone: "", locale: "en", preferences: {} } },
      } });
      const otherSession = await createSession(prisma, otherUser.id);
      const otherAccess = await signAccessToken(key, otherUser.id, otherSession.session.id, "CUSTOMER", new Date(Date.now() + 600_000));
      expect((await redeem(randomUUID(), token, otherAccess)).status).toBe(409);
      const expiresAt = new Date(Date.now() + 3_600_000);
      await prisma.abandonedCart.update({ where: { id: second.id }, data: { expiresAt: new Date(Date.now() - 1) } });
      expect((await redeem(randomUUID())).status).toBe(409);
      await prisma.abandonedCart.update({ where: { id: second.id }, data: { expiresAt } });
      await prisma.price.update({ where: { variantId }, data: { regular: 2300n } });
      const keyForRedemption = randomUUID();
      const redeemed = await Promise.all([redeem(keyForRedemption), redeem(keyForRedemption)]);
      for (const response of redeemed) {
        expect(response.status).toBe(200);
        expect(await response.json()).toEqual({
          id: second.cartId, lines: [{ variantId, quantity: 1, price: 2300, available: false }], subtotal: 2300,
        });
      }
      expect((await redeem(keyForRedemption, randomBytes(32).toString("base64url"))).status).toBe(409);
      expect((await redeem(randomUUID())).status).toBe(409);
      expect(await prisma.abandonedCart.findUniqueOrThrow({ where: { id: second.id } })).toMatchObject({
        status: "recovered", recoveredAt: expect.any(Date), recoveryDigest: null, expiresAt: null,
      });
      expect(await prisma.reservation.count({ where: { stock: { variantId } } })).toBe(0);

    } finally {
      if (oldPolicy) await prisma.setting.update({ where: { key: oldPolicy.key }, data: { value: oldPolicy.value ?? {}, public: oldPolicy.public } });
      else await prisma.setting.delete({ where: { key: "privacy-policy" } });
    }
    await prisma.rolePermission.deleteMany({ where: { roleId: role.id } });
    expect((await request("/admin/abandoned-carts")).status).toBe(403);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    await prisma.$disconnect();
  }
});
