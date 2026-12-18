import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { simpleParser, type ParsedMail } from "mailparser";
import { SMTPServer } from "smtp-server";
import { afterAll, beforeAll, expect, test } from "vitest";
import { createApp } from "../../src/app.ts";
import { createPrismaClient } from "../../src/infrastructure/database/prisma.service.ts";
import { createAccountMailer } from "../../src/infrastructure/mail/mail.service.ts";

const databaseUrl = process.env.TEST_DATABASE_URL;
if (!databaseUrl || new URL(databaseUrl).pathname !== "/shaaj_test") {
  throw new Error("Mail tests require the isolated shaaj_test database");
}

const prisma = createPrismaClient(databaseUrl);
const received = new Map<string, ParsedMail>();
const smtp = new SMTPServer({
  authOptional: true,
  disabledCommands: ["STARTTLS"],
  onData(stream, session, callback) {
    void simpleParser(stream).then((message) => {
      const recipient = session.envelope.rcptTo[0]?.address;
      if (recipient) received.set(recipient, message);
      callback();
    }).catch(callback);
  },
});

let mailer: ReturnType<typeof createAccountMailer>;
let server: Server;
let authUrl: string;

beforeAll(async () => {
  smtp.listen(0, "127.0.0.1");
  await once(smtp.server, "listening");
  const smtpPort = (smtp.server.address() as AddressInfo).port;
  mailer = createAccountMailer(
    `smtp://127.0.0.1:${smtpPort}`,
    "shop@example.test",
    "https://shop.example.test",
    "https://staff.example.test",
  );
  server = createApp(prisma, { key: randomBytes(32), send: mailer.sendVerification }).listen(0, "127.0.0.1");
  await once(server, "listening");
  authUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1/auth`;
});

afterAll(async () => {
  try {
    if (server?.listening) await new Promise<void>((resolve) => server.close(() => resolve()));
  } finally {
    if (smtp.server.listening) await new Promise<void>((resolve) => smtp.close(() => resolve()));
    await prisma.$disconnect();
  }
});

async function post(path: string, body: object): Promise<Response> {
  return fetch(`${authUrl}/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

test("registration sends a rendered verification email to local SMTP", async () => {
  const email = `mail-${randomUUID()}@example.test`;
  const registration = await post("register", {
    email,
    name: "Local Mail Fixture",
    phone: "+8801700000000",
    password: "local verification test password",
  });
  expect(registration.status).toBe(200);
  await registration.json();
  await expect.poll(() => received.get(email)?.subject).toBe("Verify your SHAAJ email address");

  const text = received.get(email)?.text;
  const link = text?.match(/https:\/\/shop\.example\.test\/bn\/verify-email#token=\S+/)?.[0];
  expect(link).toBeDefined();
  expect(text).not.toContain("{{link}}");

  const token = new URLSearchParams(new URL(link!).hash.slice(1)).get("token");
  const verified = await post("verify", { token });
  expect(verified.status).toBe(200);
  await verified.json();

  const user = await prisma.user.findUniqueOrThrow({ where: { email } });
  expect(user.status).toBe("ACTIVE");
  const proof = await prisma.token.findFirstOrThrow({ where: { userId: user.id } });
  await expect.poll(async () => {
    const event = await prisma.outbox.findUniqueOrThrow({
      where: { eventKey: `account.verification_requested:${proof.id}` },
    });
    return event.sentAt;
  }).toBeInstanceOf(Date);
});

test("customer and staff recovery templates reach local SMTP with scoped reset links", async () => {
  await mailer.sendRecovery("recovery@example.test", "customer-proof", "CUSTOMER");
  await mailer.sendRecovery("staff@example.test", "staff-proof", "STAFF");

  expect(received.get("recovery@example.test")).toMatchObject({
    subject: "Reset your SHAAJ password",
    text: expect.stringContaining("https://shop.example.test/bn/reset-password#token=customer-proof"),
  });
  expect(received.get("staff@example.test")).toMatchObject({
    subject: "Reset your SHAAJ password",
    text: expect.stringContaining("https://staff.example.test/reset-password#token=staff-proof"),
  });
});
