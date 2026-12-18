import { randomUUID } from "node:crypto";
import { once } from "node:events";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { verify } from "@node-rs/argon2";
import { afterAll, beforeAll, expect, test } from "vitest";
import { createApp } from "../../src/app.ts";
import { createPrismaClient } from "../../src/infrastructure/database/prisma.service.ts";

const connectionString = process.env.TEST_DATABASE_URL;
if (!connectionString || new URL(connectionString).pathname !== "/shaaj_test") {
  throw new Error("Registration tests require the isolated shaaj_test database");
}

const prisma = createPrismaClient(connectionString);
const registration = {
  email: `customer-${randomUUID()}@example.test`,
  name: "Example Customer",
  phone: "01700000000",
  password: "synthetic password for registration",
};
const accepted = { message: "Request accepted" };
let server: Server;
let registerUrl: string;

beforeAll(async () => {
  server = createApp(prisma).listen(0, "127.0.0.1");
  await once(server, "listening");
  registerUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1/auth/register`;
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

function post(body: string): Promise<Response> {
  return fetch(registerUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
  });
}

test("registers a pending customer and gives the same acknowledgement for concurrent case variants", async () => {
  const submissions = [
    registration,
    { ...registration, email: ` ${registration.email.toUpperCase()} ` },
  ];

  const responses = await Promise.all(submissions.map((body) => post(JSON.stringify(body))));
  for (const response of responses) {
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(accepted);
  }

  const stored = await prisma.user.findMany({
    where: { email: { equals: registration.email, mode: "insensitive" } },
    include: { customer: true },
  });
  expect(stored).toHaveLength(1);
  const [user] = stored;
  expect(user).toMatchObject({
    email: registration.email,
    kind: "CUSTOMER",
    status: "PENDING_VERIFICATION",
    verifiedAt: null,
    customer: { name: registration.name, phone: "+8801700000000", locale: "bn" },
  });
  expect(await verify(user.passwordHash, registration.password)).toBe(true);

  const duplicate = await post(JSON.stringify({
    ...registration,
    name: "Different name",
    phone: "+8801800000000",
    password: "different registration password",
  }));
  expect(duplicate.status).toBe(200);
  expect(await duplicate.json()).toEqual(accepted);

  const updated = await prisma.user.findUniqueOrThrow({
    where: { email: registration.email },
    include: { customer: true },
  });
  expect(updated).toEqual(user);
  const events = await prisma.outbox.findMany({
    where: { eventKey: `account.registered:${user.id}` },
    select: { kind: true, payload: true },
  });
  expect(events).toEqual([{
    kind: "account.registered",
    payload: { kind: "account.registered", userId: user.id },
  }]);

});

test("rejects missing phone, invalid phone, short passwords, extra fields and malformed JSON", async () => {
  const invalidBodies = [
    JSON.stringify({ ...registration, phone: undefined }),
    JSON.stringify({ ...registration, phone: "12345" }),
    JSON.stringify({ ...registration, password: "short" }),
    JSON.stringify({ ...registration, kind: "STAFF" }),
    "{",
  ];

  for (const body of invalidBodies) {
    const response = await post(body);
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: { code: "INVALID_INPUT" } });
  }
});
