import { createHash, randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, expect, test } from "vitest";
import { createApp } from "../../src/app.ts";
import { createPrismaClient } from "../../src/infrastructure/database/prisma.service.ts";

const connectionString = process.env.TEST_DATABASE_URL;
if (!connectionString || new URL(connectionString).pathname !== "/shaaj_test") {
  throw new Error("Email verification tests require the isolated shaaj_test database");
}

const prisma = createPrismaClient(connectionString);
const messages = new Map<string, string[]>();
const emailWithFailedDelivery = `failed-${randomUUID()}@example.test`;
let server: Server;
let authUrl: string;

beforeAll(async () => {
  const app = createApp(prisma, {
    key: randomBytes(32),
    send: async (email, token) => {
      if (email === emailWithFailedDelivery) throw new Error("Synthetic SMTP failure");
      messages.set(email, [...(messages.get(email) ?? []), token]);
    },
  });
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  authUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1/auth`;
});

afterAll(async () => {
  try {
    if (server?.listening) {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    }
  } finally {
    await prisma.$disconnect();
  }
});

async function post(route: string, body: object) {
  const response = await fetch(`${authUrl}/${route}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
}

async function register(email: string) {
  const response = await post("register", {
    email,
    name: "Verification Fixture",
    phone: "+8801700000000",
    password: "verification test passphrase",
  });
  expect(response.status).toBe(200);
  const [proof] = messages.get(email) ?? [];
  if (!proof) throw new Error("Expected a verification proof to be sent");
  return proof;
}

test("resend replaces the previous proof and the new proof can only be used once", async () => {
  const email = `verify-${randomUUID()}@example.test`;
  const first = await register(email);
  const user = await prisma.user.findUniqueOrThrow({ where: { email } });
  const stored = await prisma.token.findFirstOrThrow({ where: { userId: user.id } });
  expect(stored.digest).toBe(createHash("sha256").update(first).digest("hex"));
  const eventKey = `account.verification_requested:${stored.id}`;
  await expect.poll(async () => {
    const event = await prisma.outbox.findUniqueOrThrow({ where: { eventKey } });
    return { payload: event.payload, attempts: event.attempts, sent: !!event.sentAt };
  }).toEqual({
    payload: { kind: "account.verification_requested", userId: user.id, tokenId: stored.id },
    attempts: 1,
    sent: true,
  });


  const throttled = await post("resend", { email });
  expect(throttled).toEqual({ status: 200, body: { message: "Request accepted" } });
  expect(messages.get(email)).toHaveLength(1);

  await prisma.token.update({
    where: { id: stored.id },
    data: { createdAt: new Date(Date.now() - 120_000) },
  });

  const resends = await Promise.all([
    post("resend", { email: email.toUpperCase() }),
    post("resend", { email }),
  ]);
  expect(resends).toEqual([throttled, throttled]);
  expect(messages.get(email)).toHaveLength(2);
  const replacement = messages.get(email)?.at(-1);
  expect(replacement).toBeDefined();
  expect(replacement).not.toBe(first);

  expect((await post("verify", { token: first })).status).toBe(400);
  const results = await Promise.all([
    post("verify", { token: replacement }),
    post("verify", { token: replacement }),
  ]);
  expect(results.map(({ status }) => status).sort()).toEqual([200, 400]);
  const active = await prisma.user.findUniqueOrThrow({ where: { email } });
  expect(active.status).toBe("ACTIVE");
  expect(active.verifiedAt).toBeInstanceOf(Date);
  expect(await prisma.outbox.count({ where: { eventKey: `account.email_verified:${user.id}` } })).toBe(1);


  expect(await post("resend", { email })).toEqual(throttled);
  expect(messages.get(email)).toHaveLength(2);
  const unknown = `unknown-${randomUUID()}@example.test`;
  expect(await post("resend", { email: unknown })).toEqual(throttled);
  expect(messages.has(unknown)).toBe(false);
});

test("expired proofs leave the account pending", async () => {
  const email = `expired-${randomUUID()}@example.test`;
  const proof = await register(email);
  const user = await prisma.user.findUniqueOrThrow({ where: { email } });
  await prisma.token.updateMany({
    where: { userId: user.id },
    data: { expiresAt: new Date(Date.now() - 1000) },
  });
  expect((await post("verify", { token: proof })).status).toBe(400);
  expect(await prisma.user.findUniqueOrThrow({ where: { email } })).toMatchObject({
    status: "PENDING_VERIFICATION",
    verifiedAt: null,
  });
});

test("mail failure leaves the pending account and a durable unsent verification event", async () => {
  const response = await post("register", {
    email: emailWithFailedDelivery,
    name: "Outbox Fixture",
    phone: "+8801700000000",
    password: "outbox registration passphrase",
  });
  expect(response.status).toBe(200);
  const user = await prisma.user.findUniqueOrThrow({ where: { email: emailWithFailedDelivery } });
  expect(user.status).toBe("PENDING_VERIFICATION");
  const token = await prisma.token.findFirstOrThrow({ where: { userId: user.id } });

  await expect.poll(async () => {
    const event = await prisma.outbox.findUniqueOrThrow({
      where: { eventKey: `account.verification_requested:${token.id}` },
    });
    return { sentAt: event.sentAt, attempts: event.attempts };
  }).toEqual({ sentAt: null, attempts: 1 });
});
