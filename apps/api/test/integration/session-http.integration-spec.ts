import { execFileSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { parseSetCookie } from "cookie";
import { afterAll, beforeAll, expect, test } from "vitest";
import { createApp } from "../../src/app.ts";
import { createPrismaClient } from "../../src/infrastructure/database/prisma.service.ts";
import { hashPassword } from "../../src/modules/auth/services/password.service.ts";

const connectionString = process.env.TEST_DATABASE_URL;
if (!connectionString || new URL(connectionString).pathname !== "/shaaj_test") {
  throw new Error("Session HTTP tests require the isolated shaaj_test database");
}
const prisma = createPrismaClient(connectionString);
const webOrigin = "https://store.example.test";
const adminOrigin = "https://staff.example.test";
const password = "a synthetic session test passphrase";

let server: Server;
let authUrl: string;
let customerEmail: string;
let staffEmail: string;

beforeAll(async () => {
  const email = `customer-${randomUUID()}@example.test`;
  await prisma.user.create({
    data: {
      email,
      kind: "CUSTOMER",
      status: "ACTIVE",
      verifiedAt: new Date(),
      passwordHash: await hashPassword(password),
      customer: { create: { name: "Session Customer", phone: "+8801700000000", locale: "bn", preferences: {} } },
    },
  });
  customerEmail = email;
  staffEmail = `staff-${randomUUID()}@example.test`;
  const output = execFileSync(process.execPath, ["prisma/seeds/admin.seed.ts"], {
    encoding: "utf8",
    env: {
      ...process.env,
      DATABASE_URL: connectionString,
      BOOTSTRAP_STAFF_EMAIL: staffEmail,
      BOOTSTRAP_STAFF_NAME: "Session Staff",
      BOOTSTRAP_STAFF_PASSWORD: password,
    },
  });
  expect(output).toContain("Staff account and login grant created");

  const app = createApp(prisma, undefined, {
    origins: new Map([[webOrigin, "CUSTOMER"], [adminOrigin, "STAFF"]]),
    key: randomBytes(32),
    secureCookies: true,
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

function browser(origin: string) {
  const jar = new Map<string, string>();
  let csrfToken: string | undefined;
  async function request(path: string, method: string, body?: object, csrf = true) {
    const headers = new Headers({ Origin: origin });
    headers.set("Cookie", [...jar].map(([name, value]) => `${name}=${value}`).join("; "));
    if (csrf && csrfToken) headers.set("X-CSRF-Token", csrfToken);
    if (body) headers.set("Content-Type", "application/json");
    const response = await fetch(`${authUrl}/${path}`, {
      method,
      headers,
      body: body && JSON.stringify(body),
    });
    const cookies = response.headers.getSetCookie().map((header) => parseSetCookie(header));
    for (const cookie of cookies) {
      if (!cookie?.value) {
        if (cookie) jar.delete(cookie.name);
      } else {
        jar.set(cookie.name, cookie.value);
      }
    }
    return { response, cookies };
  }

  return {
    request,
    jar,
    async getCsrf() {
      const { response } = await request("csrf", "GET");
      expect(response.status).toBe(200);
      csrfToken = (await response.json()).csrfToken;
      expect(csrfToken).toEqual(expect.any(String));
    },
  };
}

test("customer login, CSRF-protected rotation and logout use scoped cookies", async () => {
  const client = browser(webOrigin);
  const { response: untrusted } = await browser("https://other.example.test").request("csrf", "GET");
  expect(untrusted.status).toBe(403);
  await untrusted.body?.cancel();
  const { response: unprotected } = await client.request("login", "POST", { email: customerEmail, password }, false);
  expect(unprotected.status).toBe(403);
  await unprotected.body?.cancel();

  await client.getCsrf();
  const { response: login, cookies } = await client.request("login", "POST", { email: customerEmail, password });
  expect(login.status).toBe(200);
  expect(await login.json()).toMatchObject({ name: "Session Customer" });
  expect(cookies.find((entry) => entry?.name === "shaaj_customer_refresh")).toMatchObject({
    httpOnly: true, secure: true, sameSite: "lax",
  });
  const first = client.jar.get("shaaj_customer_refresh");

  await client.getCsrf();
  const { response: rotated } = await client.request("refresh", "POST");
  expect(rotated.status).toBe(200);
  expect(await rotated.json()).toHaveProperty("expiresAt");
  expect(client.jar.get("shaaj_customer_refresh")).not.toEqual(first);

  await client.getCsrf();
  const { response: logout } = await client.request("logout", "POST");
  expect(logout.status).toBe(200);
  await logout.json();
  expect(client.jar.get("shaaj_customer_refresh")).toBeUndefined();
  expect(client.jar.get("shaaj_customer_access")).toBeUndefined();
});

test("staff login uses separate cookies and removal of the grant prevents refresh", async () => {
  const client = browser(adminOrigin);
  await client.getCsrf();

  const { response: crossLogin } = await client.request("staff/login", "POST", { email: customerEmail, password });
  expect(crossLogin.status).toBe(401);
  await crossLogin.json();

  const { response: staffLogin } = await client.request("staff/login", "POST", { email: staffEmail, password });
  expect(staffLogin.status).toBe(200);
  expect(await staffLogin.json()).toMatchObject({ name: "Session Staff" });
  expect(client.jar.get("shaaj_staff_refresh")).toBeDefined();
  expect(client.jar.get("shaaj_customer_refresh")).toBeUndefined();

  const staff = await prisma.user.findUniqueOrThrow({ where: { email: staffEmail } });
  await prisma.userRole.deleteMany({ where: { userId: staff.id } });
  await client.getCsrf();
  const { response: revoked } = await client.request("refresh", "POST");
  expect(revoked.status).toBe(401);
  await revoked.json();
  const { response: noGrant } = await client.request("staff/login", "POST", { email: staffEmail, password });
  expect(noGrant.status).toBe(401);
  await noGrant.json();
});
