import { execFileSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import sharp from "sharp";
import { parseSetCookie } from "cookie";
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from "vitest";
import { postShipmentCostIssues } from "../../src/modules/finance/services/inventory-cost.service.ts";
import { reserveOrderStock } from "../../src/modules/inventory/services/stock-reservation.service.ts";
import { createApp } from "../../src/app.ts";
import { loadCheckoutPolicy } from "../../src/config/checkout.config.ts";
import { guestProofHash } from "../../src/modules/cart/cart-merge.service.ts";
import { requireFreshCheckoutQuote } from "../../src/modules/checkout/services/checkout.service.ts";
import { createPrismaClient } from "../../src/infrastructure/database/prisma.service.ts";
import { mutateStaffAccess } from "../../src/modules/roles/roles.service.ts";
import { seedLocations } from "../../src/modules/locations/locations.service.ts";
import { createSession } from "../../src/modules/auth/services/session.service.ts";
import { hashPassword } from "../../src/modules/auth/services/password.service.ts";

const connectionString = process.env.TEST_DATABASE_URL;
if (!connectionString || new URL(connectionString).pathname !== "/shaaj_test") {
  throw new Error("Session HTTP tests require the isolated shaaj_test database");
}
const prisma = createPrismaClient(connectionString);
const webOrigin = "https://store.example.test";
const adminOrigin = "https://staff.example.test";
const password = "a synthetic session test passphrase";
const checkoutPolicy = loadCheckoutPolicy({
  CHECKOUT_TAX_RATE_BP: "200", CHECKOUT_TAX_ROUNDING: "half-up", CHECKOUT_COD_MAX_PAISA: "150000",
})!;

let server: Server;
let authUrl: string;
let customerEmail: string;
let staffEmail: string;
const imageObjects = new Map<string, Buffer>();
let failThumbnail = false;

function bootstrapStaff(): string {
  const email = `staff-${randomUUID()}@example.test`;
  const output = execFileSync(process.execPath, ["prisma/seeds/admin.seed.ts"], {
    encoding: "utf8",
    env: {
      ...process.env,
      DATABASE_URL: connectionString,
      BOOTSTRAP_STAFF_EMAIL: email,
      BOOTSTRAP_STAFF_NAME: "Session Staff",
      BOOTSTRAP_STAFF_PASSWORD: password,
    },
  });
  expect(output).toContain("Staff account and login grant created");

  return email;
}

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
  staffEmail = bootstrapStaff();
});

beforeEach(async () => {
  imageObjects.clear();
  failThumbnail = false;
  const app = createApp(prisma, undefined, {
    origins: new Map([[webOrigin, "CUSTOMER"], [adminOrigin, "STAFF"]]),
    key: randomBytes(32),
    secureCookies: true,
  }, undefined, {
    async putImage(key, content) {
      if (failThumbnail && key.endsWith("/thumbnail.webp")) throw new Error("Fixture storage unavailable");
      imageObjects.set(key, content);
    },
    publicUrl: (key) => `https://media.example.test/${key}`,
  }, checkoutPolicy);
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  authUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1/auth`;
});

afterEach(async () => {
  if (server?.listening) {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
});

afterAll(async () => {
  await prisma.$disconnect();
});

function browser(origin: string) {
  const jar = new Map<string, string>();
  let csrfToken: string | undefined;
  async function request(path: string, method: string, body?: object, csrf = true, idempotencyKey?: string) {
    const headers = new Headers({ Origin: origin });
    headers.set("Cookie", [...jar].map(([name, value]) => `${name}=${value}`).join("; "));
    if (csrf && csrfToken) headers.set("X-CSRF-Token", csrfToken);
    if (idempotencyKey) headers.set("Idempotency-Key", idempotencyKey);
    if (body) headers.set("Content-Type", "application/json");
    const url = path.startsWith("/") ? new URL(path, authUrl) : `${authUrl}/${path}`;
    const response = await fetch(url, {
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

test("browser origins can preflight account writes and read the public catalog", async () => {
  for (const action of ["register", "resend", "verify"]) {
    const url = `${authUrl}/${action}`;
    const options = await fetch(url, {
      method: "OPTIONS",
      headers: { Origin: webOrigin, "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "Content-Type" },
    });
    expect(options.status).toBe(204);
    expect(options.headers.get("Access-Control-Allow-Origin")).toBe(webOrigin);
    expect(options.headers.get("Access-Control-Allow-Headers")).toBe("Content-Type");

    const allowed = await browser(webOrigin).request(action, "POST", {});
    expect(allowed.response.status).toBe(400);
    expect(allowed.response.headers.get("Access-Control-Allow-Origin")).toBe(webOrigin);
    const denied = await browser("https://other.example.test").request(action, "POST", {});
    expect(denied.response.status).toBe(403);
    expect(denied.response.headers.get("Access-Control-Allow-Origin")).toBeNull();
  }

  const search = await browser(webOrigin).request("/api/v1/search", "GET");
  expect(search.response.status).toBe(200);
  expect(search.response.headers.get("Access-Control-Allow-Origin")).toBe(webOrigin);
  expect(search.response.headers.get("Access-Control-Allow-Credentials")).toBe("true");
  expect(search.response.headers.get("Vary")).toContain("Origin");

  const other = await browser("https://other.example.test").request("/api/v1/search", "GET");
  expect(other.response.status).toBe(200);
  expect(other.response.headers.get("Access-Control-Allow-Origin")).toBeNull();
  expect(other.response.headers.get("Vary")).toContain("Origin");
});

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

test("role editor requires delegation permission, handles retry and protects the last administrator", async () => {
  const email = bootstrapStaff();
  const client = browser(adminOrigin);
  await client.getCsrf();
  const { response: login } = await client.request("staff/login", "POST", { email, password });
  expect(login.status).toBe(200);
  const actor: { id: string } = await login.json();
  await client.getCsrf();

  const rolePath = "/api/v1/admin/roles";
  const { response: permissions } = await client.request("/api/v1/admin/permissions", "GET");
  expect(permissions.status).toBe(200);
  expect(await permissions.json()).toHaveProperty("items");

  const key = randomUUID();
  const name = `Staff reader ${randomUUID()}`;
  const input = { name, permissions: ["roles.read"] };
  const { response: created } = await client.request(rolePath, "POST", input, true, key);
  expect(created.status).toBe(200);
  const role = await created.json();
  const { response: retry } = await client.request(rolePath, "POST", input, true, key);
  expect(retry.status).toBe(200);
  expect(await retry.json()).toEqual(role);
  const auditRows = await prisma.audit.findMany({ where: { target: `roles/${role.id}` } });
  expect(auditRows).toHaveLength(1);
  expect(auditRows[0]).toMatchObject({ actorId: actor.id, action: "role.create" });

  const { response: conflict } = await client.request(rolePath, "POST", { ...input, name: "Changed name" }, true, key);
  expect(conflict.status).toBe(409);
  await conflict.json();

  const deniedPermission = await prisma.permission.create({
    data: { code: `test.${randomUUID()}`, description: "A grant the actor does not hold" },
  });
  const { response: denied } = await client.request(
    rolePath, "POST", { name: "Escalated role", permissions: [deniedPermission.code] }, true, randomUUID(),
  );
  expect(denied.status).toBe(403);
  await denied.json();

  const { response: remove } = await client.request(
    `/api/v1/admin/users/${actor.id}`,
    "PATCH",
    { name: "Demoted", email, active: true, roleIds: [role.id] },
    true,
    randomUUID(),
  );
  expect(remove.status).toBe(409);
  await remove.json();

  const current = await prisma.userRole.findFirstOrThrow({ where: { userId: actor.id }, include: { role: true } });
  const { response: changeAdminRole } = await client.request(
    `${rolePath}/${current.roleId}`,
    "PATCH",
    { name: current.role.name, permissions: ["roles.read"] },
    true,
    randomUUID(),
  );
  expect(changeAdminRole.status).toBe(409);
  await changeAdminRole.json();
  expect(await prisma.userRole.count({ where: { userId: actor.id, roleId: current.roleId } })).toBe(1);
  expect(await prisma.audit.count({
    where: { target: `roles/${current.roleId}`, action: "role.update" },
  })).toBe(0);

});

test("concurrent deactivations leave one administrator", async () => {
  const activeAdmin = await prisma.user.findFirstOrThrow({
    where: { kind: "STAFF", status: "ACTIVE", roles: { some: { role: { name: "Administrator" } } } },
  });
  const secondEmail = bootstrapStaff();
  const secondAdmin = await prisma.user.findUniqueOrThrow({ where: { email: secondEmail } });

  const attempts = await Promise.allSettled([
    [activeAdmin, secondAdmin],
    [secondAdmin, activeAdmin],
  ].map(async ([actor, target]) => {
    const { session } = await createSession(prisma, actor.id);
    return mutateStaffAccess(prisma, { userId: actor.id, sessionId: session.id }, randomUUID(), {
      kind: "updateStaff",
      id: target.id,
      name: target.displayName!,
      email: target.email,
      active: false,
      roleIds: [],
    });
  }));

  expect(attempts.map(({ status }) => status).sort()).toEqual(["fulfilled", "rejected"]);
  expect(await prisma.user.count({
    where: { id: { in: [activeAdmin.id, secondAdmin.id] }, status: "ACTIVE" },
  })).toBe(1);
});

async function signInStaff(email: string) {
  const client = browser(adminOrigin);
  await client.getCsrf();
  const { response } = await client.request("staff/login", "POST", { email, password });
  expect(response.status).toBe(200);
  await response.json();
  await client.getCsrf();
  return client;
}

test("editing a role revokes every affected session and leaves an unrelated session active", async () => {
  const actorEmail = bootstrapStaff();
  const actor = await signInStaff(actorEmail);
  const assignedRole = await prisma.role.create({
    data: {
      name: `Test role ${randomUUID()}`,
      permissions: {
        create: ["roles.read", "permissions.read"].map((code) => ({
          permission: { connect: { code } },
        })),
      },
    },
  });
  const targetEmail = `editor-${randomUUID()}@example.test`;
  const target = await prisma.user.create({
    data: {
      email: targetEmail,
      kind: "STAFF",
      status: "ACTIVE",
      displayName: "Target Editor",
      passwordHash: await hashPassword(password),
      roles: { create: { roleId: assignedRole.id } },
    },
  });
  const sessions = await Promise.all([signInStaff(targetEmail), signInStaff(targetEmail)]);

  const { response: before } = await sessions[0].request("/api/v1/admin/permissions", "GET");
  expect(before.status).toBe(200);
  await before.json();

  const { response: roleEdit } = await actor.request(
    `/api/v1/admin/roles/${assignedRole.id}`,
    "PATCH",
    { name: assignedRole.name, permissions: ["roles.read"] },
    true,
    randomUUID(),
  );
  expect(roleEdit.status).toBe(200);
  await roleEdit.json();

  for (const client of sessions) {
    const { response: access } = await client.request("/api/v1/admin/roles", "GET");
    expect(access.status).toBe(403);
    await access.json();
    const { response: refresh } = await client.request("refresh", "POST");
    expect(refresh.status).toBe(401);
    await refresh.json();
  }
  expect(await prisma.session.count({
    where: { userId: target.id, revokedAt: { not: null } },
  })).toBe(2);

  const { response: unaffected } = await actor.request("/api/v1/admin/roles", "GET");
  expect(unaffected.status).toBe(200);
  await unaffected.json();

  const signedInAgain = await signInStaff(targetEmail);
  const { response: allowed } = await signedInAgain.request("/api/v1/admin/roles", "GET");
  expect(allowed.status).toBe(200);
  await allowed.json();
  const { response: reduced } = await signedInAgain.request("/api/v1/admin/permissions", "GET");
  expect(reduced.status).toBe(403);
  await reduced.json();

  const { response: assignment } = await actor.request(
    `/api/v1/admin/users/${target.id}`,
    "PATCH",
    { name: "Target Editor", email: targetEmail, roleIds: [], active: true },
    true,
    randomUUID(),
  );
  expect(assignment.status).toBe(200);
  await assignment.json();
  const { response: assignmentRevoked } = await signedInAgain.request("refresh", "POST");
  expect(assignmentRevoked.status).toBe(401);
  await assignmentRevoked.json();
});

test("public settings expose only valid allowlisted values; admin writes require the scoped grant", async () => {
  const email = bootstrapStaff();
  const ungranted = await signInStaff(email);
  const settingsPath = "/api/v1/admin/settings";
  const { response: denied } = await ungranted.request(settingsPath, "GET");
  expect(denied.status).toBe(403);
  await denied.json();

  const output = execFileSync(process.execPath, ["prisma/seeds/settings.seed.ts"], {
    encoding: "utf8",
    env: { ...process.env, DATABASE_URL: connectionString, SETTINGS_OPERATOR_ROLE: "Administrator" },
  });
  expect(output).toContain("Settings permissions granted");
  const actor = await signInStaff(email);
  const { response: preflight } = await actor.request(settingsPath, "OPTIONS");
  expect(preflight.status).toBe(204);
  expect(preflight.headers.get("access-control-allow-origin")).toBe(adminOrigin);
  expect(preflight.headers.get("access-control-allow-headers")).toContain("Idempotency-Key");

  const policy = { key: "shipping-policy", value: { en: "Delivery areas", bn: "ডেলিভারি এলাকা" }, public: true };
  const requestKey = randomUUID();
  const { response: created } = await actor.request(settingsPath, "POST", policy, true, requestKey);
  expect(created.status).toBe(200);
  const stored = await created.json();
  const { response: retry } = await actor.request(settingsPath, "POST", policy, true, requestKey);
  expect(retry.status).toBe(200);
  expect(await retry.json()).toEqual(stored);

  const channels = { key: "default-notification-channels", value: { email: true, sms: false }, public: false };
  const { response: exposed } = await actor.request(settingsPath, "POST", { ...channels, public: true }, true, randomUUID());
  expect(exposed.status).toBe(400);
  await exposed.json();
  const { response: privateCreated } = await actor.request(settingsPath, "POST", channels, true, randomUUID());
  expect(privateCreated.status).toBe(200);
  await privateCreated.json();

  await prisma.setting.createMany({
    data: [
      { key: "internal-example", value: { internal: "fixture only" }, public: true },
      { key: "return-policy", value: { en: "Return text", bn: "ফেরতের নিয়ম", internal: "fixture only" }, public: true },
    ],
  });

  const publicClient = browser(webOrigin);
  const { response: publicResult } = await publicClient.request("/api/v1/settings", "GET");
  expect(publicResult.status).toBe(200);
  expect(await publicResult.json()).toMatchObject({ items: [policy], total: 1 });

  const { response: hide } = await actor.request(
    `${settingsPath}/${stored.id}`,
    "PATCH",
    { ...policy, public: false },
    true,
    randomUUID(),
  );
  expect(hide.status).toBe(200);
  await hide.json();
  const { response: publicAfter } = await publicClient.request("/api/v1/settings", "GET");
  expect(await publicAfter.json()).toMatchObject({ items: [], total: 0 });
  expect(await prisma.audit.findMany({
    where: { target: `settings/${stored.id}` },
    select: { action: true },
    orderBy: { createdAt: "asc" },
  })).toEqual([{ action: "setting.create" }, { action: "setting.update" }]);

});

test("audit reads require permission and expose identifiers without mutation payloads", async () => {
  const email = bootstrapStaff();
  const beforeGrant = await signInStaff(email);
  const path = "/api/v1/admin/audit";
  const { response: publicRead } = await browser(webOrigin).request(path, "GET");
  expect(publicRead.status).toBe(403);
  await publicRead.json();
  const { response: forbidden } = await beforeGrant.request(path, "GET");
  expect(forbidden.status).toBe(403);
  await forbidden.json();

  const output = execFileSync(process.execPath, ["prisma/seeds/permissions.seed.ts"], {
    encoding: "utf8",
    env: { ...process.env, DATABASE_URL: connectionString, AUDIT_READER_ROLE: "Administrator" },
  });
  expect(output).toContain("Audit read permission granted");
  const actor = await signInStaff(email);
  const { response: created } = await actor.request(
    "/api/v1/admin/roles", "POST", { name: `Audited role ${randomUUID()}`, permissions: [] }, true, randomUUID(),
  );
  expect(created.status).toBe(200);
  const role = await created.json();
  const { response: list } = await actor.request(`${path}?q=roles/${role.id}`, "GET");
  expect(list.status).toBe(200);
  const page = await list.json();
  expect(page.total).toBe(1);
  const item = page.items[0];
  const { response: inspect } = await actor.request(`${path}/${item.id}`, "GET");
  expect(inspect.status).toBe(200);
  expect(await inspect.json()).toEqual(item);
  expect(Object.keys(item).sort()).toEqual(["action", "actor", "actorId", "createdAt", "id", "reason", "target"]);
});

test("consent follows the published version and appends changes without duplicating retries", async () => {
  const email = bootstrapStaff();
  execFileSync(process.execPath, ["prisma/seeds/settings.seed.ts"], {
    encoding: "utf8",
    env: { ...process.env, DATABASE_URL: connectionString, SETTINGS_OPERATOR_ROLE: "Administrator" },
  });
  const operator = await signInStaff(email);
  const customer = browser(webOrigin);
  await customer.getCsrf();
  const { response: login } = await customer.request("login", "POST", { email: customerEmail, password });
  expect(login.status).toBe(200);
  const { id } = await login.json();
  const owner = await prisma.customer.findUniqueOrThrow({ where: { userId: id } });
  await customer.getCsrf();

  const privacy = "/api/v1/me/privacy";
  const consent = `${privacy}/consents/cart_recovery`;
  const url = "/api/v1/admin/settings";
  const { response: unpublished } = await customer.request(privacy, "GET");
  expect(unpublished.status).toBe(503);
  await unpublished.json();

  const policy = { key: "privacy-policy", public: true, value: { en: "Example consent policy", bn: "সম্মতির উদাহরণ", version: "fixture-v1" } };
  const { response: published } = await operator.request(url, "POST", policy, true, randomUUID());
  expect(published.status).toBe(200);
  const policyId = (await published.json()).id;

  const { response: defaults } = await customer.request(privacy, "GET");
  expect(await defaults.json()).toEqual({ policyVersion: "fixture-v1", purposes: [{ purpose: "cart_recovery", granted: false }] });

  const repeated = await Promise.all([
    customer.request(consent, "PUT", { granted: true, policyVersion: "fixture-v1" }),
    customer.request(consent, "PUT", { granted: true, policyVersion: "fixture-v1" }),
  ]);
  for (const { response } of repeated) {
    expect(response.status).toBe(200);
    await response.json();
  }

  const { response: withdrawal } = await customer.request(consent, "PUT", { granted: false, policyVersion: "fixture-v1" });
  expect(withdrawal.status).toBe(200);
  expect(await withdrawal.json()).toEqual({ purpose: "cart_recovery", granted: false });

  const recorded = await prisma.consentEvent.findMany({
    where: { customerId: owner.id }, orderBy: { sequence: "asc" }, select: { granted: true, policyVersion: true },
  });
  expect(recorded).toEqual([
    { granted: true, policyVersion: "fixture-v1" },
    { granted: false, policyVersion: "fixture-v1" },
  ]);

  const { response: regrant } = await customer.request(consent, "PUT", { granted: true, policyVersion: "fixture-v1" });
  expect(regrant.status).toBe(200);
  await regrant.json();

  const { response: changedWithSameVersion } = await operator.request(
    `${url}/${policyId}`, "PATCH", { ...policy, value: { ...policy.value, en: "Changed content" } }, true, randomUUID(),
  );
  expect(changedWithSameVersion.status).toBe(409);
  await changedWithSameVersion.json();

  const { response: revision } = await operator.request(
    `${url}/${policyId}`, "PATCH", { ...policy, value: { ...policy.value, version: "fixture-v2" } }, true, randomUUID(),
  );
  expect(revision.status).toBe(200);
  await revision.json();
  const { response: updated } = await customer.request(privacy, "GET");
  expect(await updated.json()).toEqual({ policyVersion: "fixture-v2", purposes: [{ purpose: "cart_recovery", granted: false }] });
  const { response: stale } = await customer.request(consent, "PUT", { granted: true, policyVersion: "fixture-v1" });
  expect(stale.status).toBe(409);
  await stale.json();

  const { response: staffRead } = await operator.request(privacy, "GET");
  expect(staffRead.status).toBe(403);
  await staffRead.json();
});

test("backup runs require an explicit grant and return only filtered status metadata", async () => {
  const email = bootstrapStaff();
  const ungranted = await signInStaff(email);
  const path = "/api/v1/admin/backup-runs";
  const { response: denied } = await ungranted.request(path, "GET");
  expect(denied.status).toBe(403);
  await denied.json();

  const output = execFileSync(process.execPath, ["prisma/seeds/backup.seed.ts"], {
    encoding: "utf8",
    env: { ...process.env, DATABASE_URL: connectionString, BACKUP_READER_ROLE: "Administrator" },
  });
  expect(output).toContain("Backup metadata permission granted");
  const reader = await signInStaff(email);

  const run = await prisma.backupRun.create({
    data: {
      kind: "backup",
      status: "verified",
      reference: "internal-fixture-reference",
      artifactKey: "internal/backup-artifact",
      checksum: "private-checksum-fixture",
      result: { details: "internal-result" },
      startedAt: new Date("2027-01-01T19:00:00.000Z"),
      completedAt: new Date("2027-01-01T19:10:00.000Z"),
      verifiedAt: new Date("2027-01-01T19:15:00.000Z"),
    },
  });
  const drill = await prisma.backupRun.create({
    data: {
      kind: "restore_drill",
      status: "failed",
      reference: "other-drill",
      artifactKey: "internal/restore-source",
      checksum: "private-restore-checksum",
      result: { details: "private-restore-failure" },
      startedAt: new Date("2027-01-01T19:00:00.000Z"),
    },
  });

  const { response: listed } = await reader.request(`${path}?kind=backup&status=verified&from=2027-01-02&to=2027-01-02`, "GET");
  expect(listed.status).toBe(200);
  expect(await listed.json()).toEqual({
    items: [{ id: run.id, kind: "backup", status: "verified", completedAt: "2027-01-01T19:10:00.000Z" }],
    page: 1,
    limit: 20,
    total: 1,
  });

  const { response: recoveryHistory } = await reader.request(
    `${path}?kind=restore_drill&status=failed&from=2027-01-02&to=2027-01-02&limit=1`, "GET",
  );
  expect(recoveryHistory.status).toBe(200);
  expect(recoveryHistory.headers.get("cache-control")).toBe("no-store");
  expect(await recoveryHistory.json()).toEqual({
    items: [{ id: drill.id, kind: "restore_drill", status: "failed", completedAt: null }],
    page: 1, limit: 1, total: 1,
  });
  const { response: emptyPage } = await reader.request(
    `${path}?kind=restore_drill&status=failed&limit=1&page=2`, "GET",
  );
  expect(await emptyPage.json()).toEqual({ items: [], page: 2, limit: 1, total: 1 });

  const { response: invalid } = await reader.request(`${path}?from=2027-01-03&to=2027-01-02`, "GET");
  expect(invalid.status).toBe(400);
  await invalid.json();
  const { response: mutation } = await reader.request(path, "POST", { action: "restore" });
  expect(mutation.status).toBe(404);
  await mutation.json();
});

test("customer profile and effective staff permissions resolve only from the scoped session", async () => {
  const loggedOut = browser(webOrigin);
  const { response: denied } = await loggedOut.request("/api/v1/me", "GET");
  expect(denied.status).toBe(403);
  await denied.json();

  const customer = browser(webOrigin);
  await customer.getCsrf();
  const { response: login } = await customer.request("login", "POST", { email: customerEmail, password });
  expect(login.status).toBe(200);
  const account = await login.json();
  const profile = await prisma.customer.findUniqueOrThrow({ where: { userId: account.id } });
  const { response: own } = await customer.request("/api/v1/me", "GET");
  expect(own.status).toBe(200);
  expect(own.headers.get("cache-control")).toBe("no-store");
  expect(await own.json()).toEqual({ id: profile.id, name: profile.name, phone: profile.phone, email: customerEmail });

  const { response: ownSession } = await customer.request("me", "GET");
  expect(await ownSession.json()).toEqual({ id: account.id, name: profile.name, permissions: [] });

  const email = bootstrapStaff();
  const staff = await signInStaff(email);
  const { response: access } = await staff.request("me", "GET");
  expect(access.status).toBe(200);
  expect(await access.json()).toMatchObject({
    name: "Session Staff",
    permissions: expect.arrayContaining(["roles.read", "roles.assign", "users.update"]),
  });
  const { response: forbidden } = await staff.request("/api/v1/me", "GET");
  expect(forbidden.status).toBe(403);
  await forbidden.json();
});

test("saved address defaults switch atomically and remain scoped by customer and kind", async () => {
  await seedLocations(prisma, {
    concept: [
      { code: "97", display: "Address Test Division" },
      { code: "9701", display: "Address Test District" },
      { code: "97010001", display: "Address Test Thana" },
    ],
  });
  const location = await prisma.location.findUniqueOrThrow({ where: { code: "97010001" } });
  const district = await prisma.location.findUniqueOrThrow({ where: { code: "9701" } });
  const customer = browser(webOrigin);
  await customer.getCsrf();
  const { response: login } = await customer.request("login", "POST", { email: customerEmail, password });
  expect(login.status).toBe(200);
  const actor = await login.json();
  const owner = await prisma.customer.findUniqueOrThrow({ where: { userId: actor.id } });
  await customer.getCsrf();

  const path = "/api/v1/me/addresses";
  const address = {
    locationId: location.id, recipient: "Test Buyer", phone: "01700000000",
    street: "Fixture Road 1", kind: "shipping", isDefault: false,
  };
  const invalid = await customer.request(path, "POST", { ...address, locationId: district.id }, true, randomUUID());
  expect(invalid.response.status).toBe(400);
  await invalid.response.json();

  const key = randomUUID();
  const { response: first } = await customer.request(path, "POST", address, true, key);
  expect(first.status).toBe(200);
  const firstAddress = await first.json();
  const { response: retry } = await customer.request(path, "POST", address, true, key);
  expect(await retry.json()).toEqual(firstAddress);
  expect(await prisma.address.findUniqueOrThrow({ where: { id: firstAddress.id } })).toMatchObject({
    isDefault: true, phone: "+8801700000000",
  });

  const writes = await Promise.all([
    customer.request(path, "POST", { ...address, street: "Fixture Road 2", isDefault: true }, true, randomUUID()),
    customer.request(path, "POST", { ...address, street: "Fixture Road 3", isDefault: true }, true, randomUUID()),
    customer.request(path, "POST", { ...address, kind: "billing", isDefault: true }, true, randomUUID()),
  ]);
  for (const { response } of writes) {
    expect(response.status).toBe(200);
    await response.json();
  }

  const defaults = await prisma.address.findMany({
    where: { customerId: owner.id, isDefault: true, deletedAt: null },
    orderBy: { kind: "asc" },
  });
  expect(defaults.map(({ kind }) => kind)).toEqual(["billing", "shipping"]);
  const shipping = defaults[1];
  const otherEmail = `address-owner-${randomUUID()}@example.test`;
  await prisma.user.create({
    data: {
      email: otherEmail, kind: "CUSTOMER", status: "ACTIVE", verifiedAt: new Date(),
      passwordHash: await hashPassword(password),
      customer: { create: { name: "Another Buyer", phone: "+8801700000000", locale: "bn", preferences: {} } },
    },
  });
  const other = browser(webOrigin);
  await other.getCsrf();
  const { response: otherLogin } = await other.request("login", "POST", { email: otherEmail, password });
  expect(otherLogin.status).toBe(200);
  await otherLogin.json();
  await other.getCsrf();
  const { response: otherList } = await other.request(path, "GET");
  expect(await otherList.json()).toMatchObject({ items: [], total: 0 });
  const { response: forbiddenEdit } = await other.request(`${path}/${shipping.id}`, "PATCH", address, true, randomUUID());
  expect(forbiddenEdit.status).toBe(404);
  await forbiddenEdit.json();

  const { response: edited } = await customer.request(
    `${path}/${firstAddress.id}`, "PATCH",
    { ...address, street: "Updated Fixture Road", isDefault: true }, true, randomUUID(),
  );
  expect(edited.status).toBe(200);
  await edited.json();
  expect(await prisma.address.findUniqueOrThrow({ where: { id: firstAddress.id } })).toMatchObject({
    isDefault: true, street: "Updated Fixture Road",
  });
  expect(await prisma.address.findUniqueOrThrow({ where: { id: shipping.id } })).toMatchObject({ isDefault: false });

  for (let index = 0; index < 2; index++) {
    const { response: deleted } = await customer.request(`${path}/${firstAddress.id}`, "DELETE");
    expect(deleted.status).toBe(200);
    await deleted.json();
  }
  const archived = await prisma.address.findUniqueOrThrow({ where: { id: firstAddress.id } });
  expect(archived.deletedAt).toBeInstanceOf(Date);
  expect(await prisma.address.count({
    where: { customerId: owner.id, kind: "shipping", deletedAt: null, isDefault: true },
  })).toBe(1);
});

test("staff can create and update a draft with validated category memberships", async () => {
  const email = bootstrapStaff();
  const ungranted = await signInStaff(email);
  const products = "/api/v1/admin/products";
  const categories = "/api/v1/admin/categories";
  const { response: denied } = await ungranted.request(products, "GET");
  expect(denied.status).toBe(403);
  await denied.json();

  const output = execFileSync(process.execPath, ["prisma/seeds/catalog.seed.ts"], {
    encoding: "utf8",
    env: { ...process.env, DATABASE_URL: connectionString, CATALOG_EDITOR_ROLE: "Administrator" },
  });
  expect(output).toContain("Catalog editor permissions granted");
  const editor = await signInStaff(email);
  const department = { slug: "test-apparel", names: { en: "Apparel", bn: "পোশাক" } };
  const garment = { slug: "test-shirts", names: { en: "Shirts", bn: "শার্ট" } };

  const { response: root } = await editor.request(categories, "POST", department, true, randomUUID());
  expect(root.status).toBe(200);
  const parentId = (await root.json()).id;
  const { response: child } = await editor.request(categories, "POST", { ...garment, parentId }, true, randomUUID());
  expect(child.status).toBe(200);
  const childId = (await child.json()).id;
  const { response: cycle } = await editor.request(
    `${categories}/${parentId}`, "PATCH", { ...department, parentId: childId }, true, randomUUID(),
  );
  expect(cycle.status).toBe(409);
  await cycle.json();

  const draft = {
    slug: "test-navy-shirt",
    names: { en: "Oxford Shirt", bn: "অক্সফোর্ড শার্ট" },
    details: { fit: "Regular" },
    status: "draft",
    categoryIds: [parentId, childId],
  };
  const { response: unknownCategory } = await editor.request(
    products, "POST", { ...draft, categoryIds: [randomUUID()] }, true, randomUUID(),
  );
  expect(unknownCategory.status).toBe(400);
  await unknownCategory.json();
  const { response: publish } = await editor.request(
    products, "POST", { ...draft, status: "published" }, true, randomUUID(),
  );
  expect(publish.status).toBe(400);
  await publish.json();

  const key = randomUUID();
  const { response: created } = await editor.request(products, "POST", draft, true, key);
  expect(created.status).toBe(200);
  const { id } = await created.json();
  const { response: retry } = await editor.request(
    products, "POST", { ...draft, categoryIds: [childId, parentId] }, true, key,
  );
  expect(retry.status).toBe(200);
  expect(await retry.json()).toEqual({ id });

  const { response: inspect } = await editor.request(`${products}/${id}`, "GET");
  expect(await inspect.json()).toMatchObject({ id, status: "draft", categoryIds: [parentId, childId].sort() });
  const { response: edit } = await editor.request(
    `${products}/${id}`, "PATCH", { ...draft, categoryIds: [childId] }, true, randomUUID(),
  );
  expect(edit.status).toBe(200);
  await edit.json();
  expect(await prisma.productCategory.findMany({ where: { productId: id }, select: { categoryId: true } }))
    .toEqual([{ categoryId: childId }]);
  expect(await prisma.audit.count({ where: { target: `products/${id}`, action: "product.create" } })).toBe(1);
});

test("size charts use positive measurements, link to product drafts and update through the editor API", async () => {
  const email = bootstrapStaff();
  execFileSync(process.execPath, ["prisma/seeds/catalog.seed.ts"], {
    encoding: "utf8",
    env: { ...process.env, DATABASE_URL: connectionString, CATALOG_EDITOR_ROLE: "Administrator" },
  });
  const editor = await signInStaff(email);
  const guides = "/api/v1/admin/size-guides";
  const products = "/api/v1/admin/products";
  const guide = { name: "Test Coat Chart", unit: "cm", rows: [{ size: "M", chest: 96, sleeveLength: 59.5 }] };

  for (const invalid of [
    { ...guide, rows: [{ size: "M", chest: 0 }] },
    { ...guide, rows: [{ size: "M", unit: "in", chest: 40 }] },
    { ...guide, rows: [{ size: "M", chest: 96 }, { size: "m", chest: 99 }] },
  ]) {
    const { response } = await editor.request(guides, "POST", invalid, true, randomUUID());
    expect(response.status).toBe(400);
    await response.json();
  }

  const key = randomUUID();
  const { response: created } = await editor.request(guides, "POST", guide, true, key);
  expect(created.status).toBe(200);
  const { id } = await created.json();
  const { response: retry } = await editor.request(guides, "POST", guide, true, key);
  expect(await retry.json()).toEqual({ id });

  const draft = { slug: "sample-coat-sized", names: { en: "Coat", bn: "কোট" }, sizeGuideId: id };
  const { response: product } = await editor.request(products, "POST", draft, true, randomUUID());
  expect(product.status).toBe(200);
  const productId = (await product.json()).id;
  const { sizeGuideId: _sizeGuideId, ...legacyDraft } = draft;
  const { response: edited } = await editor.request(`${products}/${productId}`, "PATCH", legacyDraft, true, randomUUID());
  expect(edited.status).toBe(200);
  await edited.json();

  const { response: linked } = await editor.request(`${products}/${productId}`, "GET");
  expect(await linked.json()).toMatchObject({ sizeGuideId: id });

  const revised = { ...guide, unit: "in", rows: [{ size: "M", chest: 38, sleeveLength: 23.5 }] };
  const { response: saved } = await editor.request(`${guides}/${id}`, "PATCH", revised, true, randomUUID());
  expect(saved.status).toBe(200);
  await saved.json();

  const anonymous = browser(webOrigin);
  const { response: publicGuide } = await anonymous.request("/api/v1/size-guides", "GET");
  expect(publicGuide.status).toBe(200);
  expect((await publicGuide.json()).items).toContainEqual({ id, ...revised });
  const { response: privateGuide } = await anonymous.request(`${guides}/${id}`, "GET");
  expect(privateGuide.status).toBe(403);
  await privateGuide.json();
});

test("variants use configured choices, canonical combinations and globally unique SKUs", async () => {
  const email = bootstrapStaff();
  execFileSync(process.execPath, ["prisma/seeds/catalog.seed.ts"], {
    encoding: "utf8",
    env: { ...process.env, DATABASE_URL: connectionString, CATALOG_EDITOR_ROLE: "Administrator" },
  });
  const editor = await signInStaff(email);
  const variantPath = "/api/v1/admin/variants";
  const attributePath = "/api/v1/admin/attributes";

  const { response: size } = await editor.request(attributePath, "POST", { name: "size", choices: ["M", "L"] }, true, randomUUID());
  expect(size.status).toBe(200);
  const { id: sizeId } = await size.json();
  const { response: color } = await editor.request(attributePath, "POST", { name: "color", choices: ["Navy", "Black"] }, true, randomUUID());
  expect(color.status).toBe(200);
  await color.json();

  const { response: draft } = await editor.request(
    "/api/v1/admin/products", "POST", { slug: "test-variant-shirt", names: { en: "Variant Shirt", bn: "শার্ট" } }, true, randomUUID(),
  );
  expect(draft.status).toBe(200);
  const { id: productId } = await draft.json();

  const payload = { productId, options: { size: "m", color: " navy " } };
  const { response: unlisted } = await editor.request(
    variantPath, "POST", { ...payload, options: { size: "XS", color: "Navy" } }, true, randomUUID(),
  );
  expect(unlisted.status).toBe(400);
  await unlisted.json();

  const requests = await Promise.all([
    editor.request(variantPath, "POST", payload, true, randomUUID()),
    editor.request(variantPath, "POST", { ...payload, options: { size: "M", color: "NAVY" } }, true, randomUUID()),
  ]);
  expect(requests.map(({ response }) => response.status).sort()).toEqual([200, 409]);
  const created = await prisma.variant.findFirstOrThrow({ where: { productId } });
  expect(created.options).toEqual({ size: "M", color: "Navy" });
  expect(created.sku).toMatch(/^TEST-VARIANT-SHIRT-NAVY-M-[0-9A-F]{16}$/);
  await Promise.all(requests.map(({ response }) => response.json()));

  const { response: collision } = await editor.request(
    variantPath, "POST", { ...payload, sku: created.sku.toLowerCase(), options: { size: "L", color: "Black" } },
    true, randomUUID(),
  );
  expect(collision.status).toBe(409);
  await collision.json();

  const { response: manual } = await editor.request(
    variantPath, "POST", { ...payload, sku: " manual-black-l ", options: { size: "L", color: "Black" } },
    true, randomUUID(),
  );
  expect(manual.status).toBe(200);
  const { id: manualId } = await manual.json();

  const { response: removal } = await editor.request(
    `${attributePath}/${sizeId}`, "PATCH", { name: "size", choices: ["M"] }, true, randomUUID(),
  );
  expect(removal.status).toBe(409);
  await removal.json();

  const { response: update } = await editor.request(
    `${variantPath}/${manualId}`, "PATCH", { ...payload, active: false, options: { size: "L", color: "Black" } },
    true, randomUUID(),
  );
  expect(update.status).toBe(200);
  await update.json();
  expect(await prisma.variant.findUniqueOrThrow({ where: { id: manualId } }))
    .toMatchObject({ sku: "MANUAL-BLACK-L", active: false });
});

test("collections show only live windows and published products in featured and item order", async () => {
  const email = bootstrapStaff();
  execFileSync(process.execPath, ["prisma/seeds/catalog.seed.ts"], {
    encoding: "utf8",
    env: { ...process.env, DATABASE_URL: connectionString, CATALOG_EDITOR_ROLE: "Administrator" },
  });
  const editor = await signInStaff(email);
  const customer = browser(webOrigin);
  const admin = "/api/v1/admin/collections";
  const publicPath = "/api/v1/collections";
  const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const products = await prisma.product.createManyAndReturn({
    data: [
      { slug: "collection-a", names: { en: "A", bn: "ক" }, descriptions: {}, details: {}, status: "published", publishedAt: yesterday },
      { slug: "collection-b", names: { en: "B", bn: "খ" }, descriptions: {}, details: {}, status: "published", publishedAt: yesterday },
      { slug: "collection-draft", names: { en: "Draft", bn: "খসড়া" }, descriptions: {}, details: {} },
    ],
    select: { id: true, slug: true },
  });
  const productsBySlug = new Map(products.map(({ slug, id }) => [slug, id]));
  const first = productsBySlug.get("collection-a")!;
  const second = productsBySlug.get("collection-b")!;
  const draft = productsBySlug.get("collection-draft")!;

  const input = {
    slug: "range-a",
    names: { en: "Collection A", bn: "সংগ্রহ ক" },
    startsAt: yesterday.toISOString(),
    items: [{ productId: first, position: 2 }, { productId: second, position: 1 }],
  };
  const invalid = await editor.request(admin, "POST", {
    ...input, slug: "without-published-items", items: [{ productId: draft, position: 1 }],
  }, true, randomUUID());
  expect(invalid.response.status).toBe(400);
  await invalid.response.json();

  const { response: firstCollection } = await editor.request(admin, "POST", input, true, randomUUID());
  expect(firstCollection.status).toBe(200);
  const collectionId = (await firstCollection.json()).id;
  const { response: featured } = await editor.request(admin, "POST", { ...input, slug: "range-featured", featured: true }, true, randomUUID());
  expect(featured.status).toBe(200);
  await featured.json();
  const { response: future } = await editor.request(admin, "POST", {
    ...input, slug: "range-future", startsAt: tomorrow.toISOString(), featured: true,
  }, true, randomUUID());
  expect(future.status).toBe(200);
  await future.json();

  const { response: live } = await customer.request(publicPath, "GET");
  const list = await live.json();
  expect(list.items.map(({ slug }: { slug: string }) => slug)).toEqual(["range-featured", "range-a"]);
  expect(list.items[0].items).toEqual([{ productId: second, position: 1 }, { productId: first, position: 2 }]);

  const { response: reorder } = await editor.request(`${admin}/${collectionId}`, "PATCH", {
    ...input, items: [{ productId: first, position: 1 }, { productId: second, position: 2 }],
  }, true, randomUUID());
  expect(reorder.status).toBe(200);
  await reorder.json();
  await prisma.product.update({ where: { id: second }, data: { status: "archived" } });

  const { response: browsed } = await customer.request(`${publicPath}/range-a`, "GET");
  expect(await browsed.json()).toMatchObject({ items: [{ productId: first, position: 1 }] });
  const { response: hidden } = await customer.request(`${publicPath}/range-future`, "GET");
  expect(hidden.status).toBe(404);
  await hidden.json();
});

test("catalog media validates image bytes and records only completed WebP renditions", async () => {
  const email = bootstrapStaff();
  execFileSync(process.execPath, ["prisma/seeds/catalog.seed.ts"], {
    encoding: "utf8",
    env: { ...process.env, DATABASE_URL: connectionString, CATALOG_EDITOR_ROLE: "Administrator" },
  });
  const editor = await signInStaff(email);
  const path = "/api/v1/admin/media";
  const jpeg = await sharp({ create: { width: 900, height: 450, channels: 3, background: "navy" } })
    .withMetadata({ orientation: 6 }).jpeg().toBuffer();
  const source = `data:image/jpeg;base64,${jpeg.toString("base64")}`;

  for (const invalid of ["https://example.test/image.jpeg", source.replace("image/jpeg", "image/png"), source.slice(0, -40)]) {
    const { response } = await editor.request(path, "POST", { source: invalid, altText: "Invalid fixture" }, true, randomUUID());
    expect(response.status).toBe(400);
    await response.json();
  }
  expect(imageObjects.size).toBe(0);

  const key = randomUUID();
  const input = { source, altText: "Navy catalog fixture" };
  failThumbnail = true;
  const { response: failed } = await editor.request(path, "POST", input, true, key);
  expect(failed.status).toBe(503);
  await failed.json();
  expect(await prisma.media.count({ where: { altText: input.altText } })).toBe(0);

  failThumbnail = false;
  const { response: uploaded } = await editor.request(path, "POST", input, true, key);
  expect(uploaded.status).toBe(200);
  const record = await uploaded.json();
  const { response: retry } = await editor.request(path, "POST", input, true, key);
  expect(await retry.json()).toEqual(record);
  expect(imageObjects.size).toBe(2);
  for (const [, bytes] of imageObjects) {
    const metadata = await sharp(bytes).metadata();
    expect(metadata.format).toBe("webp");
    expect(metadata.exif).toBeUndefined();
  }
  const { response: lookup } = await editor.request(`${path}/${record.id}`, "GET");
  expect(await lookup.json()).toMatchObject({
    altText: input.altText,
    renditions: [{ name: "display", width: 450, height: 900 }, { name: "thumbnail", width: 160, height: 320 }],
  });
});

test("SKU prices validate sale windows and apply bulk changes atomically", async () => {
  const email = bootstrapStaff();
  execFileSync(process.execPath, ["prisma/seeds/catalog.seed.ts"], {
    encoding: "utf8",
    env: { ...process.env, DATABASE_URL: connectionString, CATALOG_EDITOR_ROLE: "Administrator" },
  });
  const editor = await signInStaff(email);
  const product = await prisma.product.create({
    data: { slug: "price-fixture", names: { en: "Pricing", bn: "দাম" }, descriptions: {}, details: {} },
  });
  const first = await prisma.variant.create({
    data: { productId: product.id, sku: "PRICE-FIXTURE-M", options: { size: "M", color: "Navy" } },
  });
  const second = await prisma.variant.create({
    data: { productId: product.id, sku: "PRICE-FIXTURE-L", options: { size: "L", color: "Navy" } },
  });

  const path = "/api/v1/admin/pricing";
  const startsAt = new Date(Date.now() - 60_000).toISOString();
  const endsAt = new Date(Date.now() + 60_000).toISOString();
  const sale = { variantId: first.id, regular: 100_000, sale: 90_000, startsAt, endsAt };
  const { response: invalid } = await editor.request(path, "POST", { ...sale, endsAt: startsAt }, true, randomUUID());
  expect(invalid.status).toBe(400);
  await invalid.json();

  const key = randomUUID();
  const { response: created } = await editor.request(path, "POST", sale, true, key);
  expect(created.status).toBe(200);
  const { id } = await created.json();
  const { response: retry } = await editor.request(path, "POST", sale, true, key);
  expect(await retry.json()).toEqual({ id });

  const { response: lookup } = await editor.request(`${path}/${id}`, "GET");
  expect(await lookup.json()).toMatchObject({ regular: 100_000, sale: 90_000, effective: 90_000 });

  const { response: other } = await editor.request(path, "POST", { variantId: second.id, regular: 100_000 }, true, randomUUID());
  expect(other.status).toBe(200);
  const otherId = (await other.json()).id;
  const { response: rejectedBatch } = await editor.request(
    `${path}/batch`, "PATCH", { ids: [id, otherId], regular: 80_000 }, true, randomUUID(),
  );
  expect(rejectedBatch.status).toBe(400);
  await rejectedBatch.json();
  expect(await prisma.price.count({ where: { id: { in: [id, otherId] }, regular: 100_000n } })).toBe(2);

  const { response: bulk } = await editor.request(
    `${path}/batch`, "PATCH", { ids: [id, otherId], regular: 120_000 }, true, randomUUID(),
  );
  expect(await bulk.json()).toEqual({ changed: 2 });

  const { response: edit } = await editor.request(
    `${path}/${id}`, "PATCH", { variantId: first.id, regular: 125_000 }, true, randomUUID(),
  );
  expect(edit.status).toBe(200);
  await edit.json();
  const { response: cleared } = await editor.request(`${path}/${id}`, "GET");
  expect(await cleared.json()).toMatchObject({ regular: 125_000, sale: null, effective: 125_000 });
});

test("bulk featured updates are atomic, idempotent and audited per changed product", async () => {
  const email = bootstrapStaff();
  execFileSync(process.execPath, ["prisma/seeds/catalog.seed.ts"], {
    encoding: "utf8",
    env: { ...process.env, DATABASE_URL: connectionString, CATALOG_EDITOR_ROLE: "Administrator" },
  });
  const editor = await signInStaff(email);
  const path = "/api/v1/admin/products/batch";
  const products = await prisma.product.createManyAndReturn({
    data: ["first", "second"].map((suffix) => ({
      slug: `test-bulk-${suffix}`,
      names: { en: "Bulk fixture", bn: "নমুনা" },
      descriptions: {},
      details: {},
    })),
    select: { id: true },
  });
  const ids = products.map(({ id }) => id);

  const { response: invalid } = await editor.request(path, "PATCH", {
    ids: [ids[0], randomUUID()], featured: true,
  }, true, randomUUID());
  expect(invalid.status).toBe(400);
  await invalid.json();
  expect(await prisma.product.count({ where: { id: { in: ids }, featured: true } })).toBe(0);

  const { response: duplicate } = await editor.request(path, "PATCH", {
    ids: [ids[0], ids[0]], featured: true,
  }, true, randomUUID());
  expect(duplicate.status).toBe(400);
  await duplicate.json();

  const key = randomUUID();
  const { response: changed } = await editor.request(path, "PATCH", { ids, featured: true }, true, key);
  expect(changed.status).toBe(200);
  expect(await changed.json()).toEqual({ changed: 2 });

  const { response: retry } = await editor.request(path, "PATCH", { ids: [...ids].reverse(), featured: true }, true, key);
  expect(await retry.json()).toEqual({ changed: 2 });
  const { response: repeated } = await editor.request(path, "PATCH", { ids, featured: true }, true, randomUUID());
  expect(await repeated.json()).toEqual({ changed: 0 });
  expect(await prisma.audit.count({ where: { action: "product.update", target: { in: ids.map((id) => `products/${id}`) } } })).toBe(2);
});

test("publication requires uploaded image and priced active SKU and preserves the published state on rejected edits", async () => {
  const email = bootstrapStaff();
  execFileSync(process.execPath, ["prisma/seeds/catalog.seed.ts"], {
    encoding: "utf8",
    env: { ...process.env, DATABASE_URL: connectionString, CATALOG_EDITOR_ROLE: "Administrator" },
  });
  const editor = await signInStaff(email);
  const draft = { slug: "verified-publication-fixture", names: { en: "Publish test", bn: "প্রকাশ পরীক্ষা" } };
  const products = "/api/v1/admin/products";
  const { response: created } = await editor.request(products, "POST", draft, true, randomUUID());
  expect(created.status).toBe(200);
  const { id: productId } = await created.json();
  const path = `${products}/${productId}`;
  const publish = { ...draft, status: "published" };

  const { response: noMedia } = await editor.request(path, "PATCH", publish, true, randomUUID());
  expect(noMedia.status).toBe(409);
  await noMedia.json();

  const png = await sharp({ create: { width: 24, height: 24, channels: 3, background: "navy" } }).png().toBuffer();
  const { response: image } = await editor.request(
    "/api/v1/admin/media", "POST", { source: `data:image/png;base64,${png.toString("base64")}`, altText: "Publication fixture" },
    true, randomUUID(),
  );
  expect(image.status).toBe(200);
  const mediaId = (await image.json()).id;
  const { response: noPrice } = await editor.request(path, "PATCH", { ...publish, mediaIds: [mediaId] }, true, randomUUID());
  expect(noPrice.status).toBe(409);
  await noPrice.json();
  expect(await prisma.productMedia.count({ where: { productId } })).toBe(0);

  for (const [name, choices] of [["size", ["M", "L"]], ["color", ["Navy", "Black"]]] as const) {
    await prisma.attribute.upsert({ where: { name }, create: { name, choices: [...choices] }, update: {} });
  }
  const variantInput = { productId, options: { size: "M", color: "Navy" }, active: true };
  const { response: variant } = await editor.request("/api/v1/admin/variants", "POST", variantInput, true, randomUUID());
  expect(variant.status).toBe(200);
  const variantId = (await variant.json()).id;
  const { response: price } = await editor.request(
    "/api/v1/admin/pricing", "POST", { variantId, regular: 100_000 }, true, randomUUID(),
  );
  expect(price.status).toBe(200);
  await price.json();

  const { response: published } = await editor.request(path, "PATCH", { ...publish, mediaIds: [mediaId] }, true, randomUUID());
  expect(published.status).toBe(200);
  await published.json();
  const { response: view } = await editor.request(path, "GET");
  expect(await view.json()).toMatchObject({
    status: "published", mediaIds: [mediaId], publishedAt: expect.any(String),
  });

  const { response: collection } = await editor.request("/api/v1/admin/collections", "POST", {
    slug: "published-fixture-collection",
    names: { en: "Published", bn: "প্রকাশিত" },
    startsAt: new Date(Date.now() - 60_000).toISOString(),
    items: [{ productId, position: 1 }],
  }, true, randomUUID());
  expect(collection.status).toBe(200);
  await collection.json();
  const { response: live } = await browser(webOrigin).request("/api/v1/collections/published-fixture-collection", "GET");
  expect(await live.json()).toMatchObject({ items: [{ productId, position: 1 }] });

  const { response: removeImage } = await editor.request(path, "PATCH", { ...draft, mediaIds: [] }, true, randomUUID());
  expect(removeImage.status).toBe(409);
  await removeImage.json();
  const { response: deactivate } = await editor.request(
    `/api/v1/admin/variants/${variantId}`, "PATCH", { ...variantInput, active: false }, true, randomUUID(),
  );
  expect(deactivate.status).toBe(409);
  await deactivate.json();
  expect(await prisma.productMedia.count({ where: { productId } })).toBe(1);
  expect(await prisma.variant.findUniqueOrThrow({ where: { id: variantId } })).toMatchObject({ active: true });
});

test("public product detail localizes published data and filters related items and variants", async () => {
  const category = await prisma.category.create({ data: { slug: "detail-fixture", names: { en: "Detail", bn: "বিস্তারিত" } } });
  const media = await prisma.media.create({
    data: { objectKey: "catalog/detail-fixture/display.webp", mime: "image/webp", bytes: 10, altText: "Detail", variants: [] },
  });
  const chart = await prisma.sizeGuide.create({
    data: { name: "Detail chart", unit: "cm", rows: [{ size: "M", chest: 96 }] },
  });
  const startsAt = new Date(Date.now() - 60_000);
  const endsAt = new Date(Date.now() + 60_000);

  async function fixture(slug: string, status: string, sameCategory: boolean) {
    return prisma.product.create({
      data: {
        slug, status, publishedAt: status === "published" ? startsAt : null,
        names: { en: "Oxford shirt", bn: "অক্সফোর্ড শার্ট" }, descriptions: { en: "Cotton", bn: "সুতি" }, details: {},
        sizeGuideId: chart.id,
        media: { create: { mediaId: media.id, position: 1 } },
        categories: sameCategory ? { create: { categoryId: category.id } } : undefined,
        variants: { create: [{
          sku: `${slug.toUpperCase()}-M`, options: { size: "M", color: "Navy" },
          price: { create: { regular: 100_000n, sale: 85_000n, startsAt, endsAt } },
        }, {
          sku: `${slug.toUpperCase()}-L`, options: { size: "L", color: "Navy" }, active: false,
        }] },
      },
    });
  }

  await fixture("detail-fixture-main", "published", true);
  await fixture("detail-fixture-related", "published", true);
  await fixture("detail-fixture-unrelated", "published", false);
  await fixture("detail-fixture-draft", "draft", true);
  const root = new URL("/api/v1/products/", authUrl);
  const response = await fetch(new URL("detail-fixture-main", root), { headers: { "Accept-Language": "bn-BD,en;q=0.8" } });
  expect(response.status).toBe(200);
  expect(response.headers.get("vary")).toContain("Accept-Language");
  const detail = await response.json();
  expect(detail).toMatchObject({
    name: "অক্সফোর্ড শার্ট", description: "সুতি", price: 85_000,
    options: { size: ["M"], color: ["Navy"] },
    variants: [{ sku: "DETAIL-FIXTURE-MAIN-M", price: 85_000, available: null }],
    images: ["https://media.example.test/catalog/detail-fixture/display.webp"],
    guide: { unit: "cm", rows: [{ size: "M", chest: 96 }] },
    related: [{ slug: "detail-fixture-related", name: "অক্সফোর্ড শার্ট" }],
  });

  const english = await fetch(new URL("detail-fixture-main", root));
  expect(await english.json()).toMatchObject({ name: "Oxford shirt", description: "Cotton" });
  const hidden = await fetch(new URL("detail-fixture-draft", root));
  expect(hidden.status).toBe(404);
  await hidden.json();
});

test("gallery updates preserve order and scheduled banners reject unsafe targets", async () => {
  const email = bootstrapStaff();
  execFileSync(process.execPath, ["prisma/seeds/catalog.seed.ts"], {
    encoding: "utf8",
    env: { ...process.env, DATABASE_URL: connectionString, CATALOG_EDITOR_ROLE: "Administrator" },
  });
  const editor = await signInStaff(email);
  const [first, second] = await Promise.all(["a", "b"].map((key) => prisma.media.create({
    data: { objectKey: `catalog/gallery-${key}/display.webp`, mime: "image/webp", bytes: 10, altText: key, variants: [] },
  })));
  const names = { en: "Gallery", bn: "গ্যালারি" };
  const slug = "banner-gallery-fixture";
  const startsAt = new Date(Date.now() - 60_000);
  const product = await prisma.product.create({ data: {
    slug, names, descriptions: {}, details: {}, status: "published", publishedAt: startsAt,
    media: { create: [{ mediaId: first.id, position: 1 }, { mediaId: second.id, position: 2 }] },
    variants: { create: { sku: "BANNER-GALLERY-FIXTURE", options: { size: "M", color: "Navy" }, price: { create: { regular: 100_000n } } } },
  } });

  const { response: reorder } = await editor.request(
    `/api/v1/admin/products/${product.id}`, "PATCH",
    { slug, names, mediaIds: [second.id, first.id] }, true, randomUUID(),
  );
  expect(reorder.status).toBe(200);
  await reorder.json();
  const viewer = browser(webOrigin);
  const { response: view } = await viewer.request(`/api/v1/products/${slug}`, "GET");
  expect(await view.json()).toMatchObject({
    images: [`https://media.example.test/${second.objectKey}`, `https://media.example.test/${first.objectKey}`],
  });

  const path = "/api/v1/admin/banners";
  const banner = { mediaId: first.id, position: 2, startsAt: startsAt.toISOString(), target: `/products/${slug}` };
  for (const target of ["https://example.test", "//example.test", "/%2f%2fexample.test", "/../admin"]) {
    const { response } = await editor.request(path, "POST", { ...banner, target }, true, randomUUID());
    expect(response.status).toBe(400);
    await response.json();
  }

  const { response: created } = await editor.request(path, "POST", banner, true, randomUUID());
  expect(created.status).toBe(200);
  await created.json();
  const { response: later } = await editor.request(
    path, "POST", { ...banner, position: 1, startsAt: new Date(Date.now() + 600_000).toISOString() }, true, randomUUID(),
  );
  expect(later.status).toBe(200);
  await later.json();
  const { response: earlier } = await editor.request(
    path, "POST", { ...banner, mediaId: second.id, position: 1 }, true, randomUUID(),
  );
  expect(earlier.status).toBe(200);
  await earlier.json();

  const { response: displayed } = await viewer.request("/api/v1/banners", "GET");
  expect(await displayed.json()).toMatchObject({
    total: 2, items: [
      { position: 1, target: banner.target, imageUrl: `https://media.example.test/${second.objectKey}` },
      { position: 2, target: banner.target, imageUrl: `https://media.example.test/${first.objectKey}` },
    ],
  });
});

test("published lookbooks link to visible products and hide archived looks", async () => {
  const email = bootstrapStaff();
  execFileSync(process.execPath, ["prisma/seeds/catalog.seed.ts"], {
    encoding: "utf8",
    env: { ...process.env, DATABASE_URL: connectionString, CATALOG_EDITOR_ROLE: "Administrator" },
  });
  const editor = await signInStaff(email);
  const shopper = browser(webOrigin);
  const image = await prisma.media.create({
    data: { objectKey: "catalog/lookbook-fixture/display.webp", mime: "image/webp", bytes: 10, altText: "Outfit", variants: [] },
  });
  const product = await prisma.product.create({
    data: {
      slug: "lookbook-fixture-garment", names: { en: "Outfit", bn: "পোশাক" }, descriptions: {}, details: {},
      media: { create: { mediaId: image.id, position: 1 } },
      variants: { create: {
        sku: "LOOKBOOK-FIXTURE-GARMENT", options: { size: "M", color: "Navy" }, price: { create: { regular: 100_000n } },
      } },
    },
  });
  const api = "/api/v1/admin/lookbooks";
  const publicUrl = "/api/v1/lookbooks/fixture-outfit";
  const input = {
    slug: "fixture-outfit", names: { en: "Outfit selection", bn: "পোশাক নির্বাচন" },
    lookItems: [{ mediaId: image.id, productId: product.id, position: 1 }],
  };

  const { response: invalid } = await editor.request(api, "POST", { ...input, status: "published" }, true, randomUUID());
  expect(invalid.status).toBe(400);
  await invalid.json();
  const { response: pending } = await editor.request(api, "POST", { ...input, status: "pending" }, true, randomUUID());
  expect(pending.status).toBe(200);
  const { id } = await pending.json();
  const { response: hidden } = await shopper.request(publicUrl, "GET");
  expect(hidden.status).toBe(404);
  await hidden.json();

  const { response: publishProduct } = await editor.request(
    `/api/v1/admin/products/${product.id}`, "PATCH",
    { slug: product.slug, names: product.names, status: "published" }, true, randomUUID(),
  );
  expect(publishProduct.status).toBe(200);
  await publishProduct.json();
  const { response: published } = await editor.request(`${api}/${id}`, "PATCH", { ...input, status: "published" }, true, randomUUID());
  expect(published.status).toBe(200);
  await published.json();

  const { response: visible } = await shopper.request(publicUrl, "GET");
  expect(await visible.json()).toMatchObject({
    status: "published", lookItems: [{ productId: product.id, productSlug: product.slug, imageUrl: `https://media.example.test/${image.objectKey}` }],
  });
  const { response: archived } = await editor.request(
    `/api/v1/admin/products/${product.id}`, "PATCH",
    { slug: product.slug, names: product.names, status: "archived" }, true, randomUUID(),
  );
  expect(archived.status).toBe(200);
  await archived.json();
  const { response: removed } = await shopper.request(publicUrl, "GET");
  expect(removed.status).toBe(404);
  await removed.json();
});

test("coupon configuration validates eligibility rules and idempotent code creation", async () => {
  const email = bootstrapStaff();
  execFileSync(process.execPath, ["prisma/seeds/catalog.seed.ts"], {
    encoding: "utf8",
    env: { ...process.env, DATABASE_URL: connectionString, CATALOG_EDITOR_ROLE: "Administrator" },
  });
  const editor = await signInStaff(email);
  const path = "/api/v1/admin/coupons";
  const input = {
    code: " fixture-10 ", rules: { percent: 10, minimumSubtotal: 2000 }, maxUses: 4,
    startsAt: "2027-01-01T00:00:00.000Z", endsAt: "2027-02-01T00:00:00.000Z",
  };
  for (const invalid of [{ ...input, maxUses: 0 }, { ...input, endsAt: input.startsAt }, { ...input, rules: { percent: 101 } }]) {
    const { response } = await editor.request(path, "POST", invalid, true, randomUUID());
    expect(response.status).toBe(400);
    await response.json();
  }

  const key = randomUUID();
  const { response: created } = await editor.request(path, "POST", input, true, key);
  expect(created.status).toBe(200);
  const { id } = await created.json();
  const { response: replay } = await editor.request(path, "POST", { ...input, code: "FIXTURE-10" }, true, key);
  expect(await replay.json()).toEqual({ id });
  const { response: conflict } = await editor.request(path, "POST", { ...input, code: "fixture-10" }, true, randomUUID());
  expect(conflict.status).toBe(409);
  await conflict.json();

  const { response: read } = await editor.request(`${path}/${id}`, "GET");
  expect(await read.json()).toMatchObject({ code: "FIXTURE-10", maxUses: 4, rules: input.rules });
});

test("catalog editor search matches English and Bangla names and updates the index after edits", async () => {
  const email = bootstrapStaff();
  execFileSync(process.execPath, ["prisma/seeds/catalog.seed.ts"], {
    encoding: "utf8",
    env: { ...process.env, DATABASE_URL: connectionString, CATALOG_EDITOR_ROLE: "Administrator" },
  });
  const editor = await signInStaff(email);
  const path = "/api/v1/admin/products";
  const fixture = { slug: "unique-search-fixture", names: { en: "Indigo Kurta", bn: "নীল পাঞ্জাবি" } };
  const { response: created } = await editor.request(path, "POST", fixture, true, randomUUID());
  expect(created.status).toBe(200);
  const { id } = await created.json();
  for (const query of ["Indigo", "পাঞ্জাবি", "search-fixt"]) {
    const { response } = await editor.request(`${path}?q=${encodeURIComponent(query)}&status=draft`, "GET");
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ total: 1, items: [{ id }] });
  }

  const { response: renamed } = await editor.request(`${path}/${id}`, "PATCH", {
    ...fixture, names: { en: "Scarlet Waistcoat", bn: "লাল কোট" },
  }, true, randomUUID());
  expect(renamed.status).toBe(200);
  await renamed.json();
  const { response: prior } = await editor.request(`${path}?q=Indigo&status=draft`, "GET");
  expect(await prior.json()).toMatchObject({ total: 0 });
  const { response: updated } = await editor.request(`${path}?q=${encodeURIComponent("কোট")}`, "GET");
  expect(await updated.json()).toMatchObject({ items: expect.arrayContaining([expect.objectContaining({ id })]) });

  const plan = await prisma.$transaction(async (transaction) => {
    await transaction.$executeRaw`SET LOCAL enable_seqscan = off`;
    return transaction.$queryRaw`EXPLAIN SELECT id FROM products
      WHERE catalog_product_name_vector(names) @@ plainto_tsquery('simple'::regconfig, 'Scarlet')`;
  });
  expect(JSON.stringify(plan)).toContain("products_localized_names_fts");
});

test("FIFO transfers preserve original cost and stock corrections preserve holds and count evidence", async () => {
  const email = bootstrapStaff();
  const staff = await prisma.user.findUniqueOrThrow({ where: { email }, select: { id: true } });
  const role = await prisma.role.create({ data: { name: `Movement operator ${randomUUID()}` } });
  await prisma.user.update({ where: { email }, data: { roles: { create: { roleId: role.id } } } });
  execFileSync(process.execPath, ["prisma/seeds/inventory.seed.ts"], {
    encoding: "utf8",
    env: { ...process.env, DATABASE_URL: connectionString, INVENTORY_OPERATOR_ROLE: role.name },
  });
  const operator = await signInStaff(email);
  const choice = await prisma.warehouse.create({ data: { name: "Movement Source", code: "MOVE-SOURCE", active: true } });
  const destination = await prisma.warehouse.create({ data: { name: "Movement Target", code: "MOVE-TARGET", active: true } });
  const { variants: [variant] } = await prisma.product.create({
    data: {
      slug: "movement-fixture", names: { en: "Movement Garment" }, descriptions: {}, details: {},
      variants: { create: { sku: "MOVE-M", options: { size: "M" } } },
    },
    select: { variants: { select: { id: true } } },
  });
  const supplier = await prisma.supplier.create({
    data: { name: "Movement Supplier", phone: "+8801711001002", email: "movement@example.test", active: true },
  });
  const source = await prisma.stock.create({ data: { warehouseId: choice.id, variantId: variant.id, onHand: 4, reserved: 1 } });
  const target = await prisma.stock.create({ data: { warehouseId: destination.id, variantId: variant.id } });
  const purchase = await prisma.purchase.create({
    data: {
      supplierId: supplier.id, status: "received", reference: "MOVEMENT-PO",
      lineItems: { create: { variantId: variant.id, quantity: 4, cost: 30_000n } },
    },
    select: { id: true, lineItems: { select: { id: true } } },
  });
  const receiptLots = [];
  for (const [index, unitCost] of [30_000n, 35_000n].entries()) {
    const receivedAt = new Date(Date.UTC(2026, 11, 12 + index));
    const receipt = await prisma.receipt.create({
      data: {
        purchaseId: purchase.id, warehouseId: choice.id, staffId: staff.id,
        reference: `MOVEMENT-RECEIPT-${index}`, receivedAt,
        lines: { create: { lineId: purchase.lineItems[0].id, quantity: 2, unitCost } },
      },
      select: { lines: { select: { id: true } } },
    });
    receiptLots.push(await prisma.stockLot.create({
      data: { stockId: source.id, receiptLineId: receipt.lines[0].id, unitCost, receivedAt, sellableQty: 2 },
    }));
  }

  const transferPath = "/api/v1/admin/inventory/transfers";
  const transfer = { stockId: source.id, targetId: target.id, quantity: 3, reason: "Move counted units" };
  const { response: excess } = await operator.request(transferPath, "POST", { ...transfer, quantity: 4 }, true, randomUUID());
  expect(excess.status).toBe(409);
  await excess.json();
  const key = randomUUID();
  const { response: moved } = await operator.request(transferPath, "POST", transfer, true, key);
  expect(moved.status).toBe(200);
  const { id } = await moved.json();
  const { response: replay } = await operator.request(transferPath, "POST", transfer, true, key);
  expect(await replay.json()).toEqual({ id });

  const lots = await prisma.stockLot.findMany({ where: { stockId: target.id }, orderBy: { receivedAt: "asc" } });
  expect(lots).toMatchObject([
    { receiptLineId: receiptLots[0].receiptLineId, receivedAt: receiptLots[0].receivedAt, unitCost: 30_000n, sellableQty: 2 },
    { receiptLineId: receiptLots[1].receiptLineId, receivedAt: receiptLots[1].receivedAt, unitCost: 35_000n, sellableQty: 1 },
  ]);
  const { response: history } = await operator.request(`/api/v1/admin/movements?reference=${id}`, "GET");
  expect(await history.json()).toMatchObject({ total: 4 });
  expect(await prisma.movement.groupBy({ by: ["stockId"], where: { reference: id }, _sum: { delta: true } }))
    .toEqual(expect.arrayContaining([{ stockId: source.id, _sum: { delta: -3 } }, { stockId: target.id, _sum: { delta: 3 } }]));

  const adjustments = "/api/v1/admin/inventory/adjustments";
  const { response: held } = await operator.request(adjustments, "POST", {
    stockId: source.id, lotId: receiptLots[1].id, delta: -1, reason: "Count is lower",
  }, true, randomUUID());
  expect(held.status).toBe(409);
  await held.json();
  const adjustment = { stockId: target.id, lotId: lots[0].id, delta: 1, reason: "Verified recount" };
  const { response: missingEvidence } = await operator.request(adjustments, "POST", adjustment, true, randomUUID());
  expect(missingEvidence.status).toBe(400);
  await missingEvidence.json();
  const { response: staleEvidence } = await operator.request(
    adjustments, "POST", { ...adjustment, verifiedCount: { reference: "COUNT-1", quantity: 4 } }, true, randomUUID(),
  );
  expect(staleEvidence.status).toBe(409);
  await staleEvidence.json();
  const { response: accepted } = await operator.request(
    adjustments, "POST", { ...adjustment, verifiedCount: { reference: "COUNT-1", quantity: 3 } }, true, randomUUID(),
  );
  expect(accepted.status).toBe(200);
  expect(await accepted.json()).toMatchObject({ available: 4 });
  const { response: reused } = await operator.request(
    adjustments, "POST", { ...adjustment, verifiedCount: { reference: "COUNT-1", quantity: 4 } }, true, randomUUID(),
  );
  expect(reused.status).toBe(409);
  await reused.json();
  const { response: reduction } = await operator.request(
    adjustments, "POST", { ...adjustment, delta: -1, reason: "One fewer in recount" }, true, randomUUID(),
  );
  expect(await reduction.json()).toMatchObject({ available: 3 });
  expect(await prisma.stockLot.findUniqueOrThrow({ where: { id: lots[0].id } })).toMatchObject({
    sellableQty: 2, unitCost: 30_000n,
  });

  const order = await prisma.order.create({
    data: { number: "MOVEMENT-ORDER", status: "pending", lines: { create: { variantId: variant.id, quantity: 3 } } },
    select: { id: true, lines: { select: { id: true } } },
  });
  await prisma.$transaction((transaction) => reserveOrderStock(transaction, order.id, [destination.id], 60));
  await prisma.order.update({ where: { id: order.id }, data: { status: "confirmed", expiresAt: null } });
  const shipment = await prisma.shipment.create({
    data: { orderId: order.id, carrier: "fixture-carrier", status: "packed" },
  });
  const issue = {
    shipmentId: shipment.id, warehouseId: destination.id, actorId: staff.id,
    lines: [{ lineId: order.lines[0].id, quantity: 3 }],
  };
  await expect(prisma.$transaction((transaction) => postShipmentCostIssues(transaction, {
    ...issue, lines: [{ lineId: order.lines[0].id, quantity: 4 }],
  }))).rejects.toMatchObject({ status: 409 });

  const attempts = await Promise.all([1, 2].map(() =>
    prisma.$transaction((transaction) => postShipmentCostIssues(transaction, issue))));
  expect(attempts[0]).toEqual(attempts[1]);
  expect(attempts[0]).toEqual(expect.arrayContaining([
    expect.objectContaining({ quantity: 2, unitCost: 30_000n, lotId: lots[0].id }),
    expect.objectContaining({ quantity: 1, unitCost: 35_000n, lotId: lots[1].id }),
  ]));
  expect(attempts[0].reduce((sum, row) => sum + BigInt(row.quantity) * row.unitCost, 0n)).toBe(95_000n);
  expect(await prisma.costIssue.count({ where: { shipmentId: shipment.id } })).toBe(2);
  expect(await prisma.movement.count({ where: { reference: shipment.id } })).toBe(2);
  expect(await prisma.stock.findUnique({ where: { id: target.id }, select: { onHand: true, reserved: true } }))
    .toEqual({ onHand: 0, reserved: 0 });
  expect(await prisma.stockLot.findUnique({ where: { id: receiptLots[1].id }, select: { sellableQty: true, unitCost: true } }))
    .toEqual({ sellableQty: 1, unitCost: 35_000n });
  expect(await prisma.reservation.count({ where: { lineId: order.lines[0].id, status: "consumed" } })).toBe(1);
});

test("staff manage warehouses and inspect protected sellable SKU balances", async () => {
  const email = bootstrapStaff();
  const role = await prisma.role.create({ data: { name: `Inventory operator ${randomUUID()}` } });
  await prisma.user.update({ where: { email }, data: { roles: { create: { roleId: role.id } } } });
  const output = execFileSync(process.execPath, ["prisma/seeds/inventory.seed.ts"], {
    encoding: "utf8",
    env: { ...process.env, DATABASE_URL: connectionString, INVENTORY_OPERATOR_ROLE: role.name },
  });
  expect(output).toContain("Inventory permissions granted");
  const operator = await signInStaff(email);
  const warehouses = "/api/v1/admin/warehouses";
  const inventory = "/api/v1/admin/inventory";
  const key = randomUUID();
  const input = { name: "Dhaka Stock", code: " dha-stock ", active: true };

  const { response: created } = await operator.request(warehouses, "POST", input, true, key);
  expect(created.status).toBe(200);
  const { id } = await created.json();
  const { response: duplicate } = await operator.request(warehouses, "POST", { ...input, code: "DHA-STOCK" }, true, randomUUID());
  expect(duplicate.status).toBe(409);
  await duplicate.json();

  const { response: warehouseList } = await operator.request(`${warehouses}?q=dha-stock`, "GET");
  expect(await warehouseList.json()).toMatchObject({ total: 1, items: [{ ...input, id, code: "DHA-STOCK" }] });
  const { response: anonymous } = await browser(adminOrigin).request(inventory, "GET");
  expect(anonymous.status).toBe(403);
  await anonymous.json();

  const product = await prisma.product.create({
    data: {
      slug: "inventory-stock-fixture", names: { en: "Stock Garment" }, descriptions: {}, details: {},
      variants: { create: { sku: "STOCK-COUNTED-001", options: { size: "M" } } },
    },
    select: { variants: { select: { id: true } } },
  });
  const variantId = product.variants[0].id;
  const { id: stockId } = await prisma.stock.create({ data: { warehouseId: id, variantId, onHand: 5, reserved: 2 } });
  await expect(prisma.stock.update({ where: { id: stockId }, data: { reserved: 6 } })).rejects.toThrow();

  const { response: close } = await operator.request(`${warehouses}/${id}`, "PATCH", { active: false }, true, randomUUID());
  expect(close.status).toBe(409);
  await close.json();
  const { response: adjust } = await operator.request(
    `${inventory}/${stockId}`, "PATCH", { onHand: 10, threshold: 3 }, true, randomUUID(),
  );
  expect(adjust.status).toBe(400);
  await adjust.json();
  const { response: threshold } = await operator.request(
    `${inventory}/${stockId}`, "PATCH", { threshold: 3 }, true, randomUUID(),
  );
  expect(threshold.status).toBe(200);
  expect(await threshold.json()).toEqual({ id: stockId });

  const { response: listed } = await operator.request(`${inventory}?warehouseId=${id}&q=counted-001`, "GET");
  expect(await listed.json()).toMatchObject({
    total: 1, onHand: 5, reserved: 2, available: 3,
    items: [{ id: stockId, variantId, onHand: 5, reserved: 2, available: 3, threshold: 3 }],
  });
  const { response: read } = await operator.request(`${inventory}/${stockId}`, "GET");
  expect(await read.json()).toMatchObject({ id: stockId, threshold: 3, onHand: 5, reserved: 2, available: 3 });

  const alerts = `${inventory}/alerts?warehouseId=${id}&q=counted-001`;
  const { response: deniedAlert } = await browser(adminOrigin).request(alerts, "GET");
  expect(deniedAlert.status).toBe(403);
  await deniedAlert.json();
  const { response: low } = await operator.request(alerts, "GET");
  expect(await low.json()).toMatchObject({
    total: 1, items: [{ id: stockId, sku: "STOCK-COUNTED-001", available: 3, threshold: 3, severity: "low_stock" }],
  });
  const { response: changedThreshold } = await operator.request(
    `${inventory}/${stockId}`, "PATCH", { threshold: 2 }, true, randomUUID(),
  );
  expect(changedThreshold.status).toBe(200);
  await changedThreshold.json();
  const { response: healthy } = await operator.request(alerts, "GET");
  expect(await healthy.json()).toMatchObject({ total: 0, items: [] });
  await prisma.stock.update({ where: { id: stockId }, data: { reserved: 5 } });
  const { response: depleted } = await operator.request(alerts, "GET");
  expect(await depleted.json()).toMatchObject({
    total: 1, items: [{ id: stockId, available: 0, severity: "out_of_stock" }],
  });

  await prisma.stock.update({ where: { id: stockId }, data: { onHand: 0, reserved: 0 } });
  const { response: closed } = await operator.request(`${warehouses}/${id}`, "PATCH", { active: false }, true, randomUUID());
  expect(closed.status).toBe(200);
  await closed.json();
  const { response: readClosed } = await operator.request(`${warehouses}/${id}`, "GET");
  expect(await readClosed.json()).toMatchObject({ active: false });
  const { response: inactiveWarehouse } = await operator.request(alerts, "GET");
  expect(await inactiveWarehouse.json()).toMatchObject({ total: 0, items: [] });
});

test("search combines filters on one priced active SKU and suggests only visible product names", async () => {
  const id = (await prisma.category.create({
    data: { slug: "search-category-fixture", names: { en: "Search", bn: "খোঁজ" } },
  })).id;
  const media = await prisma.media.create({
    data: { objectKey: "catalog/search-filter-fixture/display.webp", mime: "image/webp", bytes: 10, altText: "Search", variants: [] },
  });
  const before = new Date(Date.now() - 60_000);
  const after = new Date(Date.now() + 60_000);

  for (const status of ["published", "draft"]) {
    const sku = status.toUpperCase();
    await prisma.product.create({ data: {
      slug: `search-filter-fixture-${status}`,
      names: { en: "Turquoise SearchFixture", bn: "ফিরোজা অনুসন্ধান" }, descriptions: {}, details: {},
      status, publishedAt: status === "published" ? before : null,
      categories: { create: { categoryId: id } },
      media: { create: { mediaId: media.id, position: 1 } },
      variants: { create: [
        { sku: `${sku}-FIXTURE-M-BLACK`, options: { size: "M", color: "Black" }, price: { create: { regular: 100_000n } } },
        { sku: `${sku}-FIXTURE-L-NAVY`, options: { size: "L", color: "Navy" },
          price: { create: { regular: 110_000n, sale: 80_000n, startsAt: before, endsAt: after } } },
      ] },
    } });
  }

  const root = new URL("/api/v1/search", authUrl);
  const mismatch = await fetch(`${root}?q=Turquoise&size=M&color=Navy`);
  expect(await mismatch.json()).toMatchObject({ items: [], total: 0 });

  const match = await fetch(
    `${root}?q=${encodeURIComponent("ফিরোজা")}&size=l&color=navy&category=search-category-fixture&maxPrice=85000`,
    { headers: { "Accept-Language": "bn" } },
  );
  expect(match.status).toBe(200);
  expect(await match.json()).toMatchObject({
    total: 1, items: [{ slug: "search-filter-fixture-published", name: "ফিরোজা অনুসন্ধান", price: 80_000 }],
  });

  const suggestions = await fetch(`${root}/suggestions?q=Turq`);
  expect(await suggestions.json()).toMatchObject({
    total: 1, items: [{ slug: "search-filter-fixture-published", name: "Turquoise SearchFixture" }],
  });
  const warehouse = await prisma.warehouse.create({ data: { name: "Search Stock", code: "SEARCH-STOCK", active: true } });
  const availableSku = await prisma.variant.findUniqueOrThrow({ where: { sku: "PUBLISHED-FIXTURE-M-BLACK" } });
  const reservedSku = await prisma.variant.findUniqueOrThrow({ where: { sku: "PUBLISHED-FIXTURE-L-NAVY" } });
  await prisma.stock.createMany({ data: [
    { warehouseId: warehouse.id, variantId: availableSku.id, onHand: 2, reserved: 1 },
    { warehouseId: warehouse.id, variantId: reservedSku.id, onHand: 1, reserved: 1 },
  ] });

  for (const [filters, total, price] of [
    ["available=true", 1, 100_000],
    ["available=true&size=L", 0, 0],
    ["available=false&size=L", 1, 80_000],
  ] as const) {
    const stock = await fetch(`${root}?q=Turquoise&${filters}`);
    expect(stock.status).toBe(200);
    expect(await stock.json()).toMatchObject({ total, items: total ? [{ price }] : [] });
  }
});

test("procurement creates and replaces draft cost lines atomically and rejects confirmed edits", async () => {
  const email = bootstrapStaff();
  const role = await prisma.role.create({ data: { name: `Purchase operator ${randomUUID()}` } });
  await prisma.user.update({ where: { email }, data: { roles: { create: { roleId: role.id } } } });
  execFileSync(process.execPath, ["prisma/seeds/procurement.seed.ts"], {
    encoding: "utf8",
    env: { ...process.env, DATABASE_URL: connectionString, PROCUREMENT_OPERATOR_ROLE: role.name },
  });

  const operator = await signInStaff(email);
  const path = "/api/v1/admin/purchases";
  const supplierData = { name: "Draft Supplier", phone: "+8801711001101", email: "draft@example.test" };
  const supplier = await prisma.supplier.create({ data: { ...supplierData, active: true } });
  const inactive = await prisma.supplier.create({ data: { ...supplierData, active: false } });
  const product = await prisma.product.create({
    data: {
      slug: "purchase-drafts-fixture", names: { en: "Draft garment" }, descriptions: {}, details: {},
      variants: { create: [
        { sku: "PURCHASE-DRAFT-S", options: { size: "S" } },
        { sku: "PURCHASE-DRAFT-M", options: { size: "M" } },
      ] },
    },
    select: { variants: { select: { id: true }, orderBy: { sku: "asc" } } },
  });
  const [first, second] = product.variants;
  const line = { variantId: first.id, quantity: 2, cost: 60_001 };
  const input = { supplierId: supplier.id, reference: "PURCHASE-DRAFT-001", lineItems: [line] };
  const rejected = [
    { ...input, supplierId: inactive.id },
    { ...input, lineItems: [line, { ...line, variantId: line.variantId.toUpperCase() }] },
    { ...input, lineItems: [{ ...line, variantId: randomUUID() }] },
    { ...input, lineItems: [{ ...line, quantity: 0 }] },
    { ...input, lineItems: [{ ...line, cost: 12.5 }] },
    { ...input, status: "confirmed" },
  ];
  for (const body of rejected) {
    const { response } = await operator.request(path, "POST", body, true, randomUUID());
    expect(response.status).toBe(400);
    await response.json();
  }

  const key = randomUUID();
  const { response: created } = await operator.request(path, "POST", input, true, key);
  expect(created.status).toBe(200);
  const { id } = await created.json();
  const { response: replay } = await operator.request(path, "POST", { ...input, status: "draft" }, true, key);
  expect(await replay.json()).toEqual({ id });
  const { response: duplicate } = await operator.request(path, "POST", input, true, randomUUID());
  expect(duplicate.status).toBe(409);
  await duplicate.json();

  const replacement = { variantId: second.id, quantity: 3, cost: Number.MAX_SAFE_INTEGER };
  const edited = { ...input, lineItems: [replacement] };
  const { response: updated } = await operator.request(`${path}/${id}`, "PATCH", edited, true, randomUUID());
  expect(updated.status).toBe(200);
  expect(await updated.json()).toEqual({ id });
  const { response: listed } = await operator.request(`${path}?q=purchase-draft-001&status=draft`, "GET");
  expect(await listed.json()).toMatchObject({
    total: 1, items: [{ id, supplierId: supplier.id, status: "draft", lineItems: [replacement] }],
  });

  const { response: invalidEdit } = await operator.request(
    `${path}/${id}`, "PATCH", { ...edited, lineItems: [...edited.lineItems, { ...line, variantId: randomUUID() }] }, true, randomUUID(),
  );
  expect(invalidEdit.status).toBe(400);
  await invalidEdit.json();
  const empty = await prisma.purchase.create({
    data: { supplierId: supplier.id, reference: "PURCHASE-DRAFT-EMPTY", status: "draft" },
  });
  const { response: emptyConfirmation } = await operator.request(
    `${path}/${empty.id}/confirm`, "POST", {}, true, randomUUID(),
  );
  expect(emptyConfirmation.status).toBe(409);
  await emptyConfirmation.json();

  const confirmPath = `${path}/${id}/confirm`;
  const { response: badBody } = await operator.request(confirmPath, "POST", { status: "confirmed" }, true, randomUUID());
  expect(badBody.status).toBe(400);
  await badBody.json();
  const confirmKeys = [randomUUID(), randomUUID()];
  const attempts = await Promise.all(confirmKeys.map((confirmationKey) =>
    operator.request(confirmPath, "POST", {}, true, confirmationKey)));
  expect(attempts.map(({ response }) => response.status).sort()).toEqual([200, 409]);
  await Promise.all(attempts.map(({ response }) => response.json()));
  const successfulKey = confirmKeys[attempts.findIndex(({ response }) => response.status === 200)];
  const { response: confirmReplay } = await operator.request(confirmPath, "POST", {}, true, successfulKey);
  expect(confirmReplay.status).toBe(200);
  expect(await confirmReplay.json()).toEqual({ id, status: "confirmed" });
  const { response: locked } = await operator.request(`${path}/${id}`, "PATCH", input, true, randomUUID());
  expect(locked.status).toBe(409);
  await locked.json();
  const { response: detail } = await operator.request(`${path}/${id}`, "GET");
  expect(await detail.json()).toMatchObject({ id, status: "confirmed", lineItems: [replacement] });
  expect(await prisma.audit.findMany({
    where: { target: `purchases/${id}` }, select: { action: true }, orderBy: { createdAt: "asc" },
  })).toEqual([{ action: "purchase.create" }, { action: "purchase.update" }, { action: "purchase.confirm" }]);
});

test("approved supplier return claims protect sellable, quarantined and damaged lot units", async () => {
  const email = bootstrapStaff();
  const staff = await prisma.user.findUniqueOrThrow({ where: { email }, select: { id: true } });
  const role = await prisma.role.create({ data: { name: `Supplier return reviewer ${randomUUID()}` } });
  await prisma.user.update({ where: { email }, data: { roles: { create: { roleId: role.id } } } });
  for (const [seed, variable] of [
    ["purchase-returns", "PURCHASE_RETURNS_ROLE"],
    ["supplier-payables", "SUPPLIER_PAYABLES_ROLE"],
    ["quality-control", "QUALITY_CONTROL_ROLE"],
    ["inventory-supervisor", "INVENTORY_SUPERVISOR_ROLE"],
  ]) {
    execFileSync(process.execPath, [`prisma/seeds/${seed}.seed.ts`], {
      encoding: "utf8",
      env: { ...process.env, DATABASE_URL: connectionString, [variable]: role.name },
    });
  }
  const operator = await signInStaff(email);
  const path = "/api/v1/admin/purchase-returns";
  const supplier = await prisma.supplier.create({
    data: { name: "Returns Supplier", phone: "+8801711001040", email: "returns@example.test", active: true },
  });
  const warehouse = await prisma.warehouse.create({ data: { name: "Return Warehouse", code: "RETURN-WH", active: true } });
  const { variants: [variant] } = await prisma.product.create({
    data: {
      slug: "supplier-return-fixture", names: { en: "Supplier Return Garment" }, descriptions: {}, details: {},
      variants: { create: { sku: "SUPPLIER-RETURN-M", options: { size: "M" } } },
    },
    select: { variants: { select: { id: true } } },
  });
  const purchase = await prisma.purchase.create({
    data: {
      supplierId: supplier.id, status: "received", reference: "SUPPLIER-RETURN-PO",
      lineItems: { create: { variantId: variant.id, quantity: 13, cost: 20_000n } },
    },
    select: { id: true, lineItems: { select: { id: true } } },
  });
  const receivedAt = new Date();
  const receipt = await prisma.receipt.create({
    data: {
      purchaseId: purchase.id, warehouseId: warehouse.id, staffId: staff.id, reference: "SUPPLIER-RETURN-RECEIPT", receivedAt,
      lines: { create: { lineId: purchase.lineItems[0].id, quantity: 13, unitCost: 20_000n } },
      entries: { create: {
        supplierId: supplier.id, kind: "receipt", amount: 260_000n, reference: "SUPPLIER-RETURN-RECEIPT",
        eventKey: "supplier-return-fixture-receipt", occurredAt: receivedAt,
      } },
    },
    select: { id: true, lines: { select: { id: true } }, entries: { select: { id: true } } },
  });
  const stock = await prisma.stock.create({ data: { warehouseId: warehouse.id, variantId: variant.id, onHand: 6, reserved: 2 } });
  const lot = await prisma.stockLot.create({
    data: {
      stockId: stock.id, receiptLineId: receipt.lines[0].id, unitCost: 20_000n, receivedAt,
      sellableQty: 6, quarantineQty: 4, damagedQty: 3,
    },
  });

  const request = {
    supplierId: supplier.id, reason: "Return differently graded units",
    lines: [
      { lotId: lot.id, condition: "sellable", quantity: 3 },
      { lotId: lot.id, condition: "quarantine", quantity: 3 },
      { lotId: lot.id, condition: "damaged", quantity: 2 },
    ],
  };
  const requests = await Promise.all([randomUUID(), randomUUID()].map((key) => operator.request(path, "POST", request, true, key)));
  expect(requests.map(({ response }) => response.status)).toEqual([200, 200]);
  const ids = await Promise.all(requests.map(async ({ response }) => (await response.json()).id as string));
  const transition = (id: string, action: string) =>
    operator.request(`${path}/${id}/actions`, "POST", { action, reason: "Verified supplier discussion" }, true, randomUUID());
  const approvals = await Promise.all(ids.map((id) => transition(id, "approve")));
  expect(approvals.map(({ response }) => response.status).sort()).toEqual([200, 409]);
  await Promise.all(approvals.map(({ response }) => response.json()));
  const index = approvals.findIndex(({ response }) => response.ok);
  const winner = ids[index];
  const { response: readback } = await operator.request(`${path}/${winner}`, "GET");
  expect(await readback.json()).toMatchObject({ credit: 160_000, status: "approved", approvedBy: staff.id });
  expect(await prisma.stock.findUnique({ where: { id: stock.id }, select: { onHand: true, reserved: true } }))
    .toEqual({ onHand: 6, reserved: 5 });

  const inspectionPath = "/api/v1/admin/quality-control/inspections";
  const { response: claimConflict } = await operator.request(inspectionPath, "POST", { lotId: lot.id, quantity: 2 }, true, randomUUID());
  expect(claimConflict.status).toBe(409);
  await claimConflict.json();
  const { response: disposalConflict } = await operator.request("/api/v1/admin/inventory/damaged-stock/actions", "POST", {
    lotId: lot.id, action: "dispose", quantity: 2, reason: "Test blocked disposal",
  }, true, randomUUID());
  expect(disposalConflict.status).toBe(409);
  await disposalConflict.json();

  const { response: cancelled } = await transition(winner, "cancel");
  expect(await cancelled.json()).toEqual({ id: winner, status: "cancelled" });
  const { response: inspected } = await operator.request(inspectionPath, "POST", { lotId: lot.id, quantity: 2 }, true, randomUUID());
  expect(inspected.status).toBe(200);
  await inspected.json();
  const { response: nowUnavailable } = await transition(ids[1 - index], "approve");
  expect(nowUnavailable.status).toBe(409);
  await nowUnavailable.json();
  expect(await prisma.stock.findUnique({ where: { id: stock.id }, select: { onHand: true, reserved: true } }))
    .toEqual({ onHand: 6, reserved: 2 });
  expect(await prisma.supplierEntry.count({ where: { supplierId: supplier.id, kind: "credit" } })).toBe(0);

  const { response: payment } = await operator.request("/api/v1/admin/supplier-payables/payments", "POST", {
    supplierId: supplier.id, reference: "RETURN-FIXTURE-BANK", evidenceReference: "RETURN-PAYMENT-RECORD", amount: 260_000,
    occurredAt: receivedAt.toISOString(), allocations: [{ receiptEntryId: receipt.entries[0].id, amount: 260_000 }],
  }, true, randomUUID());
  expect(await payment.json()).toMatchObject({ outstanding: 0 });

  const { response: requestedHandover } = await operator.request(path, "POST", {
    ...request, lines: [{ lotId: lot.id, condition: "sellable", quantity: 2 }],
  }, true, randomUUID());
  expect(requestedHandover.status).toBe(200);
  const handoverId = (await requestedHandover.json()).id;
  const handoverPath = `${path}/${handoverId}/actions`;
  const handover = { action: "complete", reason: "Supplier received two units", handoverReference: "SIGNED-RETURN-104" };
  const { response: premature } = await operator.request(handoverPath, "POST", handover, true, randomUUID());
  expect(premature.status).toBe(409);
  await premature.json();
  const { response: approved } = await transition(handoverId, "approve");
  expect(approved.status).toBe(200);
  await approved.json();
  const { response: missingEvidence } = await operator.request(
    handoverPath, "POST", { action: "complete", reason: handover.reason }, true, randomUUID(),
  );
  expect(missingEvidence.status).toBe(400);
  await missingEvidence.json();

  const keys = [randomUUID(), randomUUID()];
  const completions = await Promise.all(keys.map((key) => operator.request(handoverPath, "POST", handover, true, key)));
  expect(completions.map(({ response }) => response.status).sort()).toEqual([200, 409]);
  const completedIndex = completions.findIndex(({ response }) => response.ok);
  const completionsBodies = await Promise.all(completions.map(({ response }) => response.json()));
  expect(completionsBodies[completedIndex]).toEqual({ id: handoverId, status: "completed", credit: 40_000 });
  const { response: replay } = await operator.request(handoverPath, "POST", handover, true, keys[completedIndex]);
  expect(await replay.json()).toEqual(completionsBodies[completedIndex]);

  expect(await prisma.stock.findUnique({ where: { id: stock.id }, select: { onHand: true, reserved: true } }))
    .toEqual({ onHand: 4, reserved: 2 });
  const { response: supplierBalance } = await operator.request(
    `/api/v1/admin/supplier-payables?supplierId=${supplier.id}`, "GET",
  );
  expect(await supplierBalance.json()).toMatchObject({
    items: [{ liability: 260_000, paid: 260_000, credits: 40_000, outstanding: -40_000 }],
  });
  expect(await prisma.supplierEntry.findMany({
    where: { purchaseReturnId: handoverId }, select: { receiptId: true, kind: true, amount: true },
  })).toEqual([{ receiptId: receipt.id, kind: "credit", amount: 40_000n }]);
  expect(await prisma.movement.count({ where: { reference: handoverId } })).toBe(1);

});

test("quarantine claims serialize and completed inspections release only accepted stock", async () => {
  const email = bootstrapStaff();
  const role = await prisma.role.create({ data: { name: `Lot inspector ${randomUUID()}` } });
  await prisma.user.update({ where: { email }, data: { roles: { create: { roleId: role.id } } } });
  for (const [seed, variable] of [
    ["procurement", "PROCUREMENT_OPERATOR_ROLE"],
    ["inventory", "INVENTORY_OPERATOR_ROLE"],
    ["quality-control", "QUALITY_CONTROL_ROLE"],
  ]) {
    execFileSync(process.execPath, [`prisma/seeds/${seed}.seed.ts`], {
      encoding: "utf8",
      env: { ...process.env, DATABASE_URL: connectionString, [variable]: role.name },
    });
  }
  const operator = await signInStaff(email);
  const path = "/api/v1/admin/quality-control/inspections";
  const supplier = await prisma.supplier.create({
    data: { name: "Inspection Supplier", phone: "+8801711001030", email: "inspection@example.test", active: true },
  });
  const warehouse = await prisma.warehouse.create({
    data: { name: "Inspection Warehouse", code: "INSPECTION-WH", active: true },
  });
  const { variants: [variant] } = await prisma.product.create({
    data: {
      slug: "inspection-fixture", names: { en: "Inspection Garment" }, descriptions: {}, details: {},
      variants: { create: { sku: "INSPECTION-M", options: { size: "M" } } },
    },
    select: { variants: { select: { id: true } } },
  });
  const purchase = await prisma.purchase.create({
    data: { supplierId: supplier.id, status: "confirmed", reference: "INSPECTION-PO",
      lineItems: { create: { variantId: variant.id, quantity: 10, cost: 34_000n } } },
    select: { id: true, lineItems: { select: { id: true } } },
  });
  const { response: receipt } = await operator.request(`/api/v1/admin/purchases/${purchase.id}/receipts`, "POST", {
    warehouseId: warehouse.id, lineId: purchase.lineItems[0].id, quantity: 10, reference: "INSPECTION-RECEIPT",
  }, true, randomUUID());
  expect(receipt.status).toBe(200);
  await receipt.json();
  const lot = await prisma.stockLot.findFirstOrThrow({
    where: { receiptLine: { lineId: purchase.lineItems[0].id } },
  });

  const attempted = await Promise.all([randomUUID(), randomUUID()].map((key) =>
    operator.request(path, "POST", { lotId: lot.id, quantity: 8 }, true, key)));
  expect(attempted.map(({ response }) => response.status).sort()).toEqual([200, 409]);
  const claimBodies = await Promise.all(attempted.map(({ response }) => response.json()));
  const initial = claimBodies[attempted.findIndex(({ response }) => response.ok)].id;
  const { response: pending } = await operator.request(`${path}/${initial}`, "GET");
  expect(await pending.json()).toMatchObject({ quarantine: 10, availableToInspect: 2, status: "pending" });
  const { response: cancelled } = await operator.request(
    `${path}/${initial}/cancel`, "POST", { reason: "Repeat the count" }, true, randomUUID(),
  );
  expect(await cancelled.json()).toEqual({ id: initial, status: "cancelled" });

  for (const [quantity, accepted, rejected] of [[6, 5, 1], [4, 3, 1]]) {
    const { response: claimed } = await operator.request(path, "POST", { lotId: lot.id, quantity }, true, randomUUID());
    expect(claimed.status).toBe(200);
    const { id } = await claimed.json();
    const result = { accepted, rejected, reason: "Rejected seams" };
    const key = randomUUID();
    const { response: wrong } = await operator.request(
      `${path}/${id}/complete`, "POST", { ...result, rejected: 0 }, true, randomUUID(),
    );
    expect(wrong.status).toBe(400);
    await wrong.json();
    const { response: completed } = await operator.request(`${path}/${id}/complete`, "POST", result, true, key);
    expect(completed.status).toBe(200);
    const output = await completed.json();
    expect(output).toEqual({ id, status: "completed", sellableAdded: accepted, damagedAdded: rejected });
    const { response: replay } = await operator.request(`${path}/${id}/complete`, "POST", result, true, key);
    expect(await replay.json()).toEqual(output);
  }
  const { response: stock } = await operator.request(`/api/v1/admin/inventory/${lot.stockId}`, "GET");
  expect(await stock.json()).toMatchObject({ available: 8, damaged: 2, quarantine: 0 });
  expect(await prisma.stockLot.findUnique({ where: { id: lot.id }, select: { unitCost: true, sellableQty: true } }))
    .toEqual({ unitCost: 34_000n, sellableQty: 8 });
  expect(await prisma.damageEvent.count({ where: { lotId: lot.id, kind: "inspection_reject" } })).toBe(2);
  expect(await prisma.supplierEntry.count({ where: { supplierId: supplier.id } })).toBe(1);
  const { response: list } = await operator.request(`${path}?warehouseId=${warehouse.id}&status=completed`, "GET");
  expect(await list.json()).toMatchObject({ total: 2, items: [{ availableToInspect: 0 }, { availableToInspect: 0 }] });

  const damaged = "/api/v1/admin/inventory/damaged-stock";
  const disposal = { lotId: lot.id, action: "dispose", quantity: 2, reason: "Defects could not be repaired" };
  const { response: unauthorizedDisposal } = await operator.request(`${damaged}/actions`, "POST", disposal, true, randomUUID());
  expect(unauthorizedDisposal.status).toBe(403);
  await unauthorizedDisposal.json();

  execFileSync(process.execPath, ["prisma/seeds/inventory-supervisor.seed.ts"], {
    encoding: "utf8",
    env: { ...process.env, DATABASE_URL: connectionString, INVENTORY_SUPERVISOR_ROLE: role.name },
  });
  const supervisor = await signInStaff(email);
  const { response: damagedList } = await supervisor.request(`${damaged}?warehouseId=${warehouse.id}`, "GET");
  expect(await damagedList.json()).toMatchObject({
    total: 1, items: [{ lotId: lot.id, quantity: 2, unitCost: 34_000, receiptLineId: lot.receiptLineId }],
  });
  const disposalKey = randomUUID();
  const { response: disposed } = await supervisor.request(`${damaged}/actions`, "POST", disposal, true, disposalKey);
  expect(disposed.status).toBe(200);
  const disposalResult = await disposed.json();
  expect(disposalResult).toMatchObject({ remainingDamaged: 0, loss: 68_000 });
  const { response: disposalReplay } = await supervisor.request(`${damaged}/actions`, "POST", disposal, true, disposalKey);
  expect(await disposalReplay.json()).toEqual(disposalResult);
  const { response: repeatedDisposal } = await supervisor.request(`${damaged}/actions`, "POST", disposal, true, randomUUID());
  expect(repeatedDisposal.status).toBe(409);
  await repeatedDisposal.json();

  await prisma.stock.update({ where: { id: lot.stockId }, data: { reserved: 8 } });
  const additional = { lotId: lot.id, action: "damage", quantity: 1, reason: "Later seam defect" };
  const { response: reservedDamage } = await supervisor.request(`${damaged}/actions`, "POST", additional, true, randomUUID());
  expect(reservedDamage.status).toBe(409);
  await reservedDamage.json();
  await prisma.stock.update({ where: { id: lot.stockId }, data: { reserved: 7 } });
  const { response: recordedDamage } = await supervisor.request(`${damaged}/actions`, "POST", additional, true, randomUUID());
  expect(await recordedDamage.json()).toMatchObject({ remainingDamaged: 1, loss: 0 });
  expect(await prisma.financialEvent.findMany({
    where: { damage: { lotId: lot.id } }, select: { amount: true, kind: true, direction: true },
  })).toEqual([{ amount: 68_000n, kind: "stock_loss", direction: "debit" }]);
  expect(await prisma.stock.findUniqueOrThrow({
    where: { id: lot.stockId }, select: { onHand: true, reserved: true },
  })).toEqual({ onHand: 7, reserved: 7 });
});

test("verified supplier payments allocate once against remaining receipt liabilities", async () => {
  const email = bootstrapStaff();
  const staff = await prisma.user.findUniqueOrThrow({ where: { email }, select: { id: true } });
  const role = await prisma.role.create({ data: { name: `Payment verifier ${randomUUID()}` } });
  await prisma.user.update({ where: { email }, data: { roles: { create: { roleId: role.id } } } });
  execFileSync(process.execPath, ["prisma/seeds/supplier-payables.seed.ts"], {
    encoding: "utf8",
    env: { ...process.env, DATABASE_URL: connectionString, SUPPLIER_PAYABLES_ROLE: role.name },
  });
  const operator = await signInStaff(email);
  const base = "/api/v1/admin/supplier-payables";
  const path = `${base}/payments`;
  const supplier = await prisma.supplier.create({
    data: { name: "Payment Supplier", phone: "+8801711001020", email: "payment-supplier@example.test", active: true },
  });
  const warehouse = await prisma.warehouse.create({
    data: { name: "Payment Warehouse", code: "PAYMENT-WH", active: true },
  });
  const purchase = await prisma.purchase.create({
    data: { supplierId: supplier.id, status: "received", reference: "PAYMENT-PO" },
  });
  const occurredAt = "2026-11-19T12:00:00.000Z";
  const receipt = await prisma.receipt.create({
    data: {
      purchaseId: purchase.id, warehouseId: warehouse.id, staffId: staff.id, reference: "PAYMENT-RECEIPT",
      receivedAt: new Date(occurredAt),
      entries: { create: [
        { supplierId: supplier.id, kind: "receipt", amount: 100_000n, reference: "PAYMENT-RECEIPT",
          eventKey: "payment-fixture-receipt", occurredAt: new Date(occurredAt) },
        { supplierId: supplier.id, kind: "credit", amount: 10_000n, reference: "PAYMENT-CREDIT",
          eventKey: "payment-fixture-credit", occurredAt: new Date(occurredAt) },
      ] },
    },
    select: { entries: { where: { kind: "receipt" }, select: { id: true } } },
  });
  const receiptEntryId = receipt.entries[0].id;
  const input = {
    supplierId: supplier.id, reference: "BANK-TEST-001", evidenceReference: "FINANCE-TEST-001",
    amount: 60_000, occurredAt, allocations: [{ receiptEntryId, amount: 60_000 }],
  };
  const invalid = [
    { ...input, evidenceReference: "" },
    { ...input, amount: 59_999 },
  ];
  for (const body of invalid) {
    const { response } = await operator.request(path, "POST", body, true, randomUUID());
    expect(response.status).toBe(400);
    await response.json();
  }

  const keys = [randomUUID(), randomUUID()];
  const references = [input.reference, "BANK-TEST-002"];
  const attempts = await Promise.all(references.map((reference, index) =>
    operator.request(path, "POST", { ...input, reference }, true, keys[index])));
  expect(attempts.map(({ response }) => response.status).sort()).toEqual([200, 409]);
  const winner = attempts.findIndex(({ response }) => response.ok);
  const bodies = await Promise.all(attempts.map(({ response }) => response.json()));
  expect(bodies[winner]).toMatchObject({ outstanding: 30_000 });

  const { response: replay } = await operator.request(path, "POST", { ...input, reference: references[winner] }, true, keys[winner]);
  expect(await replay.json()).toEqual(bodies[winner]);
  const { response: balance } = await operator.request(`${base}?supplierId=${supplier.id}`, "GET");
  expect(await balance.json()).toMatchObject({
    total: 1, items: [{ supplierId: supplier.id, liability: 100_000, paid: 60_000, credits: 10_000, outstanding: 30_000 }],
  });
  const { response: entries } = await operator.request(
    `${base}/entries?supplierId=${supplier.id}&kind=payment&from=2026-11-19&to=2026-11-19`, "GET",
  );
  expect(await entries.json()).toMatchObject({
    total: 1, items: [{
      id: bodies[winner].id, amount: 60_000, evidenceReference: input.evidenceReference,
      allocations: [{ receiptEntryId, amount: 60_000 }],
    }],
  });
  expect(await prisma.supplierPaymentAllocation.count({ where: { receiptEntryId } })).toBe(1);
  expect(await prisma.audit.count({ where: { target: `supplier-entries/${bodies[winner].id}`, action: "supplier-payment.record" } }))
    .toBe(1);
});

test("supplier invoice matching uses exact receipt liabilities without posting them twice", async () => {
  const email = bootstrapStaff();
  const staff = await prisma.user.findUniqueOrThrow({ where: { email }, select: { id: true } });
  const role = await prisma.role.create({ data: { name: `Invoice verifier ${randomUUID()}` } });
  await prisma.user.update({ where: { email }, data: { roles: { create: { roleId: role.id } } } });
  execFileSync(process.execPath, ["prisma/seeds/supplier-payables.seed.ts"], {
    encoding: "utf8",
    env: { ...process.env, DATABASE_URL: connectionString, SUPPLIER_PAYABLES_ROLE: role.name },
  });
  const operator = await signInStaff(email);
  const path = "/api/v1/admin/supplier-payables/invoices";
  const supplier = await prisma.supplier.create({
    data: { name: "Invoice Supplier", phone: "+8801711001010", email: "invoice@example.test", active: true },
  });
  const other = await prisma.supplier.create({
    data: { name: "Other Invoice Supplier", phone: "+8801711001011", email: "other-invoice@example.test", active: true },
  });
  const warehouse = await prisma.warehouse.create({
    data: { name: "Invoice Warehouse", code: "INVOICE-WH", active: true },
  });
  const purchase = await prisma.purchase.create({
    data: { supplierId: supplier.id, status: "received", reference: "INVOICE-PO" },
  });
  const date = new Date("2026-12-19T12:00:00Z");
  const receiptIds = [];
  for (const [index, amount] of [360_006n, 240_004n].entries()) {
    const reference = `INVOICE-RECEIPT-${index}`;
    const receipt = await prisma.receipt.create({
      data: {
        purchaseId: purchase.id, warehouseId: warehouse.id, staffId: staff.id, reference, receivedAt: date,
        entries: { create: {
          supplierId: supplier.id, kind: "receipt", amount, reference, eventKey: reference, occurredAt: date,
        } },
      },
      select: { id: true },
    });
    receiptIds.push(receipt.id);
  }

  const input = { supplierId: supplier.id, reference: "INV-COUNTED", receiptIds, total: 600_010, invoicedAt: "2026-12-19" };
  const { response: noGrant } = await browser(adminOrigin).request(path, "GET");
  expect(noGrant.status).toBe(403);
  await noGrant.json();
  const { response: malformed } = await operator.request(path, "POST", { ...input, total: "wrong" }, true, randomUUID());
  expect(malformed.status).toBe(400);
  await malformed.json();
  const invalidMatches = [
    { ...input, total: 600_009 },
    { ...input, supplierId: other.id },
  ];
  for (const match of invalidMatches) {
    const { response } = await operator.request(path, "POST", match, true, randomUUID());
    expect(response.status).toBe(409);
    await response.json();
  }

  const keys = [randomUUID(), randomUUID()];
  const references = [input.reference, "INV-COMPETING"];
  const attempts = await Promise.all(references.map((reference, index) =>
    operator.request(path, "POST", { ...input, reference }, true, keys[index])));
  expect(attempts.map(({ response }) => response.status).sort()).toEqual([200, 409]);
  const winner = attempts.findIndex(({ response }) => response.ok);
  const results = await Promise.all(attempts.map(({ response }) => response.json()));
  expect(results[winner]).toMatchObject({ status: "verified" });

  const { response: replay } = await operator.request(path, "POST", {
    ...input, reference: references[winner], receiptIds: [...receiptIds].reverse(), total: "600010",
  }, true, keys[winner]);
  expect(await replay.json()).toEqual(results[winner]);
  const { response: listed } = await operator.request(`${path}?supplierId=${supplier.id}&from=2026-12-19&to=2026-12-19`, "GET");
  expect(await listed.json()).toMatchObject({
    total: 1,
    items: [{
      ...results[winner], total: 600_010,
      receipts: expect.arrayContaining([{ receiptId: receiptIds[0], amount: 360_006 }, { receiptId: receiptIds[1], amount: 240_004 }]),
    }],
  });
  expect(await prisma.supplierEntry.count({ where: { supplierId: supplier.id } })).toBe(2);
  expect(await prisma.supplierInvoiceReceipt.count({ where: { receiptId: { in: receiptIds } } })).toBe(2);
});

test("counted receipts post owned quantities to quarantine once and reject over-receiving", async () => {
  const email = bootstrapStaff();
  const role = await prisma.role.create({ data: { name: `Goods receiver ${randomUUID()}` } });
  await prisma.user.update({ where: { email }, data: { roles: { create: { roleId: role.id } } } });
  execFileSync(process.execPath, ["prisma/seeds/procurement.seed.ts"], {
    encoding: "utf8",
    env: { ...process.env, DATABASE_URL: connectionString, PROCUREMENT_OPERATOR_ROLE: role.name },
  });
  execFileSync(process.execPath, ["prisma/seeds/inventory.seed.ts"], {
    encoding: "utf8",
    env: { ...process.env, DATABASE_URL: connectionString, INVENTORY_OPERATOR_ROLE: role.name },
  });
  const operator = await signInStaff(email);
  const supplier = await prisma.supplier.create({
    data: { name: "Receipt Supplier", phone: "+8801711001001", email: "receipt@example.test", active: true },
  });
  const warehouse = await prisma.warehouse.create({ data: { name: "Receipt Warehouse", code: "RECEIPT-WH", active: true } });
  const { variants: [variant] } = await prisma.product.create({
    data: {
      slug: "receipt-fixture", names: { en: "Receipt Garment" }, descriptions: {}, details: {},
      variants: { create: { sku: "RECEIPT-M", options: { size: "M" } } },
    },
    select: { variants: { select: { id: true } } },
  });
  const purchase = await prisma.purchase.create({
    data: {
      supplierId: supplier.id, status: "confirmed", reference: "RECEIPT-PO",
      lineItems: { create: { variantId: variant.id, quantity: 10, cost: 60_001n } },
    },
    select: { id: true },
  });
  const purchasePath = `/api/v1/admin/purchases/${purchase.id}`;
  const { response: found } = await operator.request(purchasePath, "GET");
  const { lineItems: [{ id: lineId }] } = await found.json();
  const path = `${purchasePath}/receipts`;
  const input = { warehouseId: warehouse.id, lineId, quantity: 6, reference: "RECEIPT-FIRST" };
  const key = randomUUID();

  const { response: first } = await operator.request(path, "POST", input, true, key);
  expect(first.status).toBe(200);
  const recorded = await first.json();
  expect(recorded).toMatchObject({ quantity: 6, status: "confirmed", quarantineAdded: 6 });

  const { response: replay } = await operator.request(path, "POST", input, true, key);
  expect(await replay.json()).toEqual(recorded);
  const { response: tooMany } = await operator.request(
    path, "POST", { ...input, quantity: 5, reference: "RECEIPT-EXCESS" }, true, randomUUID(),
  );
  expect(tooMany.status).toBe(409);
  await tooMany.json();

  const attempts = await Promise.all(["RECEIPT-FINAL-A", "RECEIPT-FINAL-B"].map((reference) =>
    operator.request(path, "POST", { ...input, quantity: 4, reference }, true, randomUUID())));
  expect(attempts.map(({ response }) => response.status).sort()).toEqual([200, 409]);
  for (const { response } of attempts) {
    const body = await response.json();
    if (response.ok) expect(body).toMatchObject({ quantity: 4, status: "received", quarantineAdded: 4 });
  }

  const balance = await prisma.stock.findUniqueOrThrow({
    where: { warehouseId_variantId: { warehouseId: warehouse.id, variantId: variant.id } },
    select: { id: true, onHand: true, reserved: true, lots: {
      select: { unitCost: true, sellableQty: true, quarantineQty: true }, orderBy: { quarantineQty: "desc" },
    } },
  });
  expect(balance).toMatchObject({
    onHand: 0, reserved: 0,
    lots: [
      { unitCost: 60_001n, sellableQty: 0, quarantineQty: 6 },
      { unitCost: 60_001n, sellableQty: 0, quarantineQty: 4 },
    ],
  });
  expect(await prisma.supplierEntry.findMany({
    where: { supplierId: supplier.id }, orderBy: { amount: "desc" }, select: { kind: true, amount: true },
  })).toEqual([{ kind: "receipt", amount: 360_006n }, { kind: "receipt", amount: 240_004n }]);
  expect(await prisma.purchase.findUnique({ where: { id: purchase.id }, select: { status: true } }))
    .toEqual({ status: "received" });
  expect(await prisma.audit.count({ where: { target: `receipts/${recorded.id}`, action: "receipt.create" } })).toBe(1);

  const { response: inventory } = await operator.request(
    `/api/v1/admin/inventory?warehouseId=${warehouse.id}&variantId=${variant.id}`, "GET",
  );
  expect(await inventory.json()).toMatchObject({
    total: 1, onHand: 0, available: 0,
    items: [{ id: balance.id, onHand: 0, reserved: 0, available: 0, quarantine: 10, damaged: 0 }],
  });
  const { response: stock } = await operator.request(`/api/v1/admin/inventory/${balance.id}`, "GET");
  expect(await stock.json()).toMatchObject({ id: balance.id, available: 0, quarantine: 10, damaged: 0 });

  const { response: closeWarehouse } = await operator.request(
    `/api/v1/admin/warehouses/${warehouse.id}`, "PATCH", { active: false }, true, randomUUID(),
  );
  expect(closeWarehouse.status).toBe(409);
  await closeWarehouse.json();
});

test("procurement staff keep idempotent supplier records and scoped purchase history after deactivation", async () => {
  const email = bootstrapStaff();
  const path = "/api/v1/admin/suppliers";
  const ungranted = await signInStaff(email);
  const { response: denied } = await ungranted.request(path, "GET");
  expect(denied.status).toBe(403);
  await denied.json();

  const output = execFileSync(process.execPath, ["prisma/seeds/procurement.seed.ts"], {
    encoding: "utf8",
    env: { ...process.env, DATABASE_URL: connectionString, PROCUREMENT_OPERATOR_ROLE: "Administrator" },
  });
  expect(output).toContain("Procurement permissions granted");
  const operator = await signInStaff(email);
  const input = { name: "Blue Loom", email: "LoOm@example.test", phone: "+8801711001100", active: true };
  const key = randomUUID();

  const { response: noCsrf } = await operator.request(path, "POST", input, false, key);
  expect(noCsrf.status).toBe(403);
  await noCsrf.json();
  const { response: missingKey } = await operator.request(path, "POST", input);
  expect(missingKey.status).toBe(400);
  await missingKey.json();

  const attempts = await Promise.all([
    operator.request(path, "POST", input, true, key),
    operator.request(path, "POST", { ...input, email: "loom@example.test" }, true, key),
  ]);
  expect(attempts.map(({ response }) => response.status)).toEqual([200, 200]);
  const { id } = await attempts[0].response.json();
  expect(await attempts[1].response.json()).toEqual({ id });
  const { response: changed } = await operator.request(path, "POST", { ...input, name: "Other name" }, true, key);
  expect(changed.status).toBe(409);
  await changed.json();

  const other = await prisma.supplier.create({ data: { ...input, name: "Separate supplier" } });
  await prisma.purchase.createMany({
    data: [
      { supplierId: id, reference: "SUP-001", status: "draft", createdAt: new Date("2026-11-01T00:00:00Z") },
      { supplierId: id, reference: "SUP-002", status: "confirmed", createdAt: new Date("2026-11-02T00:00:00Z") },
      { supplierId: other.id, reference: "SUP-003", status: "confirmed", createdAt: new Date("2026-11-03T00:00:00Z") },
    ],
  });

  const { response: update } = await operator.request(`${path}/${id}`, "PATCH", { active: false }, true, randomUUID());
  expect(update.status).toBe(200);
  expect(await update.json()).toEqual({ id });

  const { response: read } = await operator.request(`${path}/${id}`, "GET");
  expect(await read.json()).toEqual({ ...input, id, email: "loom@example.test", active: false });
  const { response: list } = await operator.request(`${path}?q=blue%20loom&limit=1`, "GET");
  expect(await list.json()).toMatchObject({ total: 1, items: [{ id }] });
  const { response: history } = await operator.request(`${path}/${id}/purchases?limit=1`, "GET");
  expect(await history.json()).toMatchObject({
    total: 2, page: 1, limit: 1, items: [{ reference: "SUP-002", status: "confirmed" }],
  });
  const { response: unknown } = await operator.request(`${path}/${randomUUID()}/purchases`, "GET");
  expect(unknown.status).toBe(404);
  await unknown.json();

  expect(await prisma.audit.findMany({
    where: { target: `suppliers/${id}` }, select: { action: true }, orderBy: { createdAt: "asc" },
  })).toEqual([{ action: "supplier.create" }, { action: "supplier.update" }]);
});

test("catalog listings browse current sales and paginate the most recently published garments", async () => {
  const media = await prisma.media.create({
    data: { objectKey: "catalog/listings/display.webp", mime: "image/webp", bytes: 10, altText: "Catalog", variants: [] },
  });
  const now = Date.now();
  const yesterday = new Date(now - 86_400_000);
  const twoDaysAgo = new Date(now - 172_800_000);
  const tomorrow = new Date(now + 86_400_000);
  const regular = { regular: 50_000n };
  const currentSale = { regular: 110_000n, sale: 80_000n, startsAt: yesterday, endsAt: tomorrow };
  const upcomingSale = { ...currentSale, startsAt: tomorrow, endsAt: new Date(now + 172_800_000) };
  const expiredSale = { ...currentSale, startsAt: twoDaysAgo, endsAt: yesterday };
  const fixtures = [
    { slug: "sale", publishedAt: twoDaysAgo, price: currentSale },
    { slug: "expired", publishedAt: yesterday, price: expiredSale },
    { slug: "upcoming", publishedAt: yesterday, price: upcomingSale },
    { slug: "inactive", publishedAt: yesterday, price: currentSale, active: false },
    { slug: "future", publishedAt: tomorrow, price: currentSale },
    { slug: "draft", publishedAt: null, price: currentSale },
  ];

  for (const { slug, publishedAt, price, active = true } of fixtures) {
    await prisma.product.create({ data: {
      slug: `listing-case-${slug}`,
      names: { en: "ListingChecklist", bn: "বিশেষ পোশাক" }, descriptions: {}, details: {},
      status: publishedAt ? "published" : "draft", publishedAt,
      media: { create: { mediaId: media.id, position: 1 } },
      variants: { create: [
        { sku: `LISTING-${slug.toUpperCase()}-REGULAR`, options: { size: "M", color: "Black" }, price: { create: regular } },
        { sku: `LISTING-${slug.toUpperCase()}-PROMO`, options: { size: "L", color: "Navy" }, active, price: { create: price } },
      ] },
    } });
  }

  const root = new URL("/api/v1/search", authUrl);
  root.searchParams.set("q", "ListingChecklist");
  root.searchParams.set("listing", "sale");
  const sale = await fetch(root, { headers: { "Accept-Language": "bn" } });
  expect(sale.status).toBe(200);
  expect(await sale.json()).toMatchObject({
    total: 1, items: [{ slug: "listing-case-sale", name: "বিশেষ পোশাক", price: 80_000 }],
  });

  root.searchParams.set("size", "M");
  const wrongVariant = await fetch(root);
  expect(await wrongVariant.json()).toMatchObject({ total: 0, items: [] });

  root.searchParams.delete("size");
  root.searchParams.set("listing", "new-arrivals");
  root.searchParams.set("page", "2");
  root.searchParams.set("limit", "2");
  const arrivals = await fetch(root);
  expect(arrivals.status).toBe(200);
  expect(await arrivals.json()).toMatchObject({
    total: 4, page: 2, limit: 2,
    items: [{ slug: "listing-case-upcoming" }, { slug: "listing-case-sale", price: 50_000 }],
  });

  root.searchParams.set("sort", "price-asc");
  const wrongSort = await fetch(root);
  expect(wrongSort.status).toBe(400);
  await wrongSort.json();
});

test("best sellers rank delivered checkout units for matching visible variants", async () => {
  const token = randomUUID();
  const method = await prisma.shippingMethod.create({
    data: { name: "Catalog fixture shipping", carrier: "Manual", active: true, fee: 0n,
      zone: { create: { name: "Catalog fixture zone", active: true } } },
  });
  const cart = await prisma.cart.create({
    data: { status: "converted", guestHash: token, guestExpiresAt: new Date(Date.now() + 60_000), lastActivityAt: new Date() },
  });
  const media = await prisma.media.create({
    data: { objectKey: `catalog/best-sellers/${token}`, mime: "image/webp", bytes: 10, altText: "Ranking", variants: [] },
  });
  const patterns = [
    { key: "first", size: "M", units: 8, status: "delivered", published: true },
    { key: "second", size: "M", units: 3, status: "delivered", published: true },
    { key: "confirmed", size: "M", units: 99, status: "confirmed", published: true },
    { key: "hidden", size: "M", units: 99, status: "delivered", published: false },
    { key: "large", size: "L", units: 50, status: "delivered", published: true },
  ];
  for (const { key, size, units, status, published } of patterns) {
    const product = await prisma.product.create({
      data: {
        slug: `audit-bestseller-${key}`, names: { en: "AuditRanking" }, descriptions: {}, details: {},
        status: published ? "published" : "draft", publishedAt: published ? new Date() : null,
        media: { create: { mediaId: media.id, position: 1 } },
        variants: { create: { sku: `AUDIT-RANK-${key.toUpperCase()}`, options: { size, color: "Black" },
          price: { create: { regular: 1000n } } } },
      },
      include: { variants: true },
    });
    const total = 1000n * BigInt(units);
    const quote = await prisma.quote.create({
      data: { cartId: cart.id, methodId: method.id, address: {}, breakdown: {}, total, expiresAt: new Date() },
    });
    await prisma.order.create({
      data: {
        number: `AUDIT-RANK-${key}`, status, quoteId: quote.id, guestHash: token, paymentMethod: "cod",
        riskStatus: "pending", address: {}, subtotal: total, discount: 0n, tax: 0n, shipping: 0n, total,
        lines: { create: { variantId: product.variants[0].id, quantity: units, unitPrice: 1000n } },
      },
    });
  }
  const path = "/api/v1/search?q=AuditRanking&size=M";
  const ranked = await browser(webOrigin).request(`${path}&listing=best-sellers`, "GET");
  expect(ranked.response.status).toBe(200);
  const best = await ranked.response.json();
  expect(best.total).toBe(2);
  expect(best.items.map(({ slug }: { slug: string }) => slug)).toEqual(["audit-bestseller-first", "audit-bestseller-second"]);
  const sorted = await browser(webOrigin).request(`${path}&sort=sales`, "GET");
  expect((await sorted.response.json()).items.map(({ slug }: { slug: string }) => slug)).toEqual([
    "audit-bestseller-first", "audit-bestseller-second", "audit-bestseller-confirmed",
  ]);
});

test("delivery zones enforce coverage uniqueness and expose eligible location rates", async () => {
  const email = bootstrapStaff();
  const role = await prisma.role.create({ data: { name: `Shipping operator ${randomUUID()}` } });
  await prisma.user.update({ where: { email }, data: { roles: { create: { roleId: role.id } } } });
  execFileSync(process.execPath, ["prisma/seeds/shipping.seed.ts"], {
    encoding: "utf8", env: { ...process.env, DATABASE_URL: connectionString, SHIPPING_OPERATOR_ROLE: role.name },
  });
  const operator = await signInStaff(email);
  const division = await prisma.location.create({ data: { code: "96", level: "division", name: "Fixture division" } });
  const district = await prisma.location.create({ data: { code: "9601", level: "district", name: "Fixture district", parentId: division.id, parentCode: division.code } });
  const upazila = await prisma.location.create({ data: { code: "96010001", level: "upazila", name: "Fixture upazila", parentId: district.id, parentCode: district.code } });
  const zones = "/api/v1/admin/zones";
  const methods = "/api/v1/admin/shipping-methods";
  const zoneInput = { name: "Regional", active: true, locationIds: [division.id] };
  const retryKey = randomUUID();
  const created = await operator.request(zones, "POST", zoneInput, true, retryKey);
  expect(created.response.status).toBe(200);
  const zone = await created.response.json();
  const replay = await operator.request(zones, "POST", zoneInput, true, retryKey);
  expect(await replay.response.json()).toEqual(zone);
  const conflict = await operator.request(zones, "POST", { ...zoneInput, name: "Other" }, true, retryKey);
  expect(conflict.response.status).toBe(409);
  const duplicate = await operator.request(zones, "POST", { ...zoneInput, name: "Duplicate" }, true, randomUUID());
  expect(duplicate.response.status).toBe(409);
  const method = await operator.request(methods, "POST", { zoneId: zone.id, name: "Standard", carrier: "Manual", fee: 5000, active: true }, true, randomUUID());
  expect(method.response.status).toBe(200);
  const methodId = (await method.response.json()).id;
  const publicMethods = `/api/v1/shipping-methods?locationId=${upazila.id}`;
  const listed = await browser(webOrigin).request(publicMethods, "GET");
  expect(await listed.response.json()).toMatchObject({ total: 1, items: [{ id: methodId, fee: 5000 }] });
  const nearer = await operator.request(zones, "POST", { name: "Local", active: false, locationIds: [district.id] }, true, randomUUID());
  expect(nearer.response.status).toBe(200);
  const nearerZone = await nearer.response.json();
  const blocked = await browser(webOrigin).request(publicMethods, "GET");
  expect(await blocked.response.json()).toMatchObject({ total: 0, items: [] });
  const conflictingEdit = await operator.request(`${zones}/${nearerZone.id}`, "PATCH", { locationIds: [division.id] }, true, randomUUID());
  expect(conflictingEdit.response.status).toBe(409);
  const stillBlocked = await browser(webOrigin).request(publicMethods, "GET");
  expect(await stillBlocked.response.json()).toMatchObject({ total: 0 });
  const removeLocal = await operator.request(`${zones}/${nearerZone.id}`, "PATCH", { locationIds: [] }, true, randomUUID());
  expect(removeLocal.response.status).toBe(200);
  const changeFee = await operator.request(`${methods}/${methodId}`, "PATCH", { fee: 7500 }, true, randomUUID());
  expect(changeFee.response.status).toBe(200);
  const repriced = await browser(webOrigin).request(publicMethods, "GET");
  expect(await repriced.response.json()).toMatchObject({ total: 1, items: [{ id: methodId, fee: 7500 }] });
  const denied = await browser(adminOrigin).request(zones, "GET");
  expect(denied.response.status).toBe(403);
  const badFee = await operator.request(methods, "POST", { zoneId: zone.id, name: "Invalid", carrier: "Manual", fee: -1, active: true }, true, randomUUID());
  expect(badFee.response.status).toBe(400);
  expect(await prisma.audit.count({ where: { target: `zones/${zone.id}`, action: "zone.create" } })).toBe(1);
});

test("guest cart proof isolates baskets and item edits reprice without reservations", async () => {
  const token = randomUUID();
  const media = await prisma.media.create({ data: { objectKey: `cart/${token}`, mime: "image/webp", bytes: 10, altText: "Cart fixture", variants: [] } });
  const product = await prisma.product.create({
    data: {
      slug: `cart-${token}`, status: "published", publishedAt: new Date(Date.now() - 60_000), names: { en: "Cart fixture" }, descriptions: {}, details: {},
      media: { create: { mediaId: media.id, position: 1 } },
      variants: { create: { sku: `CART-${token.toUpperCase()}`, options: { size: "M", color: "Blue" }, price: { create: { regular: 1000n } } } },
    }, select: { id: true, variants: { select: { id: true } } },
  });
  const variantId = product.variants[0].id;
  const warehouse = await prisma.warehouse.create({ data: { code: `CART-${token}`, name: "Cart warehouse", active: true } });
  await prisma.stock.create({ data: { warehouseId: warehouse.id, variantId, onHand: 4 } });
  const first = browser(webOrigin);
  const second = browser(webOrigin);
  const path = `/api/v1/cart/items/${variantId}`;
  expect((await first.request(path, "PUT", { quantity: 1 })).response.status).toBe(403);
  await first.getCsrf();
  const added = await first.request(path, "PUT", { quantity: 2 });
  expect(added.response.status).toBe(200);
  expect(added.cookies.find((cookie) => cookie?.name === "shaaj_guest_cart")).toMatchObject({ httpOnly: true, sameSite: "lax", secure: true });
  const body = await added.response.json();
  expect(body).toMatchObject({ lines: [{ variantId, quantity: 2, unitPrice: 1000, available: true }], subtotal: 2000 });
  expect(await prisma.cart.findUniqueOrThrow({ where: { id: body.id } })).not.toMatchObject({ guestHash: first.jar.get("shaaj_guest_cart") });
  const empty = await second.request("/api/v1/cart", "GET");
  expect(await empty.response.json()).toMatchObject({ id: null, lines: [], subtotal: 0 });
  await second.getCsrf();
  expect((await second.request(path, "DELETE")).response.status).toBe(403);
  await prisma.price.update({ where: { variantId }, data: { regular: 1500n } });
  const repriced = await first.request("/api/v1/cart", "GET");
  expect(await repriced.response.json()).toMatchObject({ subtotal: 3000, lines: [{ unitPrice: 1500, available: true }] });
  const increased = await first.request(path, "PUT", { quantity: 5 });
  expect(await increased.response.json()).toMatchObject({ lines: [{ quantity: 5, available: false }] });
  expect(await prisma.reservation.count({ where: { line: { variantId } } })).toBe(0);
  const simultaneous = await Promise.all([2, 3].map((quantity) => first.request(path, "PUT", { quantity })));
  expect(simultaneous.map(({ response }) => response.status)).toEqual([200, 200]);
  expect(await prisma.cartLine.count({ where: { cartId: body.id, variantId } })).toBe(1);
  const account = browser(webOrigin);
  await account.getCsrf();
  const login = await account.request("login", "POST", { email: customerEmail, password });
  expect(login.response.status).toBe(200);
  await account.getCsrf();
  const ownCart = await account.request(path, "PUT", { quantity: 1 });
  const ownBody = await ownCart.response.json();
  expect(ownBody).toMatchObject({ lines: [{ variantId, quantity: 1 }] });
  expect(ownBody.id).not.toBe(body.id);
  await prisma.product.update({ where: { id: product.id }, data: { status: "draft" } });
  const discontinued = await first.request("/api/v1/cart", "GET");
  expect(await discontinued.response.json()).toMatchObject({ subtotal: 0, lines: [{ unitPrice: null, available: false }] });
  const deleted = await first.request(path, "DELETE");
  expect(deleted.response.status).toBe(200);
  const read = await first.request("/api/v1/cart", "GET");
  expect(await read.response.json()).toMatchObject({ lines: [], subtotal: 0 });
  await prisma.cart.update({ where: { id: body.id }, data: { guestExpiresAt: new Date(0) } });
  expect((await first.request("/api/v1/cart", "GET")).response.status).toBe(403);
  expect(first.jar.has("shaaj_guest_cart")).toBe(false);
});

test("sign-in merges a guest cart once and merge retries preserve ownership", async () => {
  const token = randomUUID();
  const email = `merge-${token}@example.test`;
  const customerUserId = "7c4ebae8-d3c1-42dd-a6d0-2f6272b4ca70";
  await prisma.user.create({ data: { id: customerUserId, email, kind: "CUSTOMER", status: "ACTIVE", verifiedAt: new Date(), passwordHash: await hashPassword(password), customer: { create: { name: "Merge customer", phone: "+8801700000000", locale: "en", preferences: {} } } } });
  const media = await prisma.media.create({ data: { objectKey: `merge/${token}`, mime: "image/webp", bytes: 10, altText: "Merge fixture", variants: [] } });
  const product = await prisma.product.create({
    data: { slug: `merge-${token}`, status: "published", publishedAt: new Date(Date.now() - 60_000), names: { en: "Merge fixture" }, descriptions: {}, details: {}, media: { create: { mediaId: media.id, position: 1 } }, variants: { create: { sku: `MERGE-${token.toUpperCase()}`, options: { size: "M", color: "Blue" }, price: { create: { regular: 1000n } } } } },
    select: { variants: { select: { id: true } } },
  });
  const variantId = product.variants[0].id;
  const warehouse = await prisma.warehouse.create({ data: { code: `MERGE-${token}`, name: "Merge warehouse", active: true } });
  await prisma.stock.create({ data: { warehouseId: warehouse.id, variantId, onHand: 2000 } });
  const path = `/api/v1/cart/items/${variantId}`;
  const account = browser(webOrigin);
  await account.getCsrf();
  expect((await account.request("login", "POST", { email, password })).response.status).toBe(200);
  await account.getCsrf();
  expect((await account.request(path, "PUT", { quantity: 600 })).response.status).toBe(200);
  const guest = browser(webOrigin);
  await guest.getCsrf();
  expect((await guest.request(path, "PUT", { quantity: 401 })).response.status).toBe(200);
  const proof = guest.jar.get("shaaj_guest_cart");
  expect(proof).toBeDefined();
  // Fail only this fixture's next session insert, after the merge has run.
  await prisma.$executeRaw`
    ALTER TABLE sessions ADD CONSTRAINT fixture_reject_merge_session
    CHECK (user_id <> '7c4ebae8-d3c1-42dd-a6d0-2f6272b4ca70'::uuid) NOT VALID
  `;
  try {
    const failed = await guest.request("login", "POST", { email, password });
    expect(failed.response.status).toBe(500);
    expect(guest.jar.get("shaaj_guest_cart")).toBe(proof);
    expect(await prisma.cartMerge.count({ where: { customer: { userId: customerUserId } } })).toBe(0);
    const cart = await guest.request("/api/v1/cart", "GET");
    expect(cart.response.status).toBe(200);
    expect(await cart.response.json()).toMatchObject({ lines: [{ quantity: 401 }] });
  } finally {
    await prisma.$executeRaw`ALTER TABLE sessions DROP CONSTRAINT fixture_reject_merge_session`;
  }

  const competing = browser(webOrigin);
  await competing.getCsrf();
  competing.jar.set("shaaj_guest_cart", proof!);
  const logins = await Promise.all([guest, competing].map((client) => client.request("login", "POST", { email, password })));
  expect(logins.map(({ response }) => response.status)).toEqual([200, 200]);
  await guest.getCsrf();
  const read = await guest.request("/api/v1/cart", "GET");
  const result = await read.response.json();
  expect(result.lines.find((line: { variantId: string }) => line.variantId === variantId)).toMatchObject({ quantity: 1001, available: false });
  expect(await prisma.cartMerge.count({ where: { customer: { user: { email } } } })).toBe(1);
  const key = randomUUID();
  guest.jar.set("shaaj_guest_cart", proof!);
  const first = await guest.request("/api/v1/cart/merge", "POST", undefined, true, key);
  expect(first.response.status).toBe(200);
  const merged = await first.response.json();
  const retry = await guest.request("/api/v1/cart/merge", "POST", undefined, true, key);
  expect(await retry.response.json()).toEqual(merged);
  const newGuest = browser(webOrigin);
  await newGuest.getCsrf();
  expect((await newGuest.request(path, "PUT", { quantity: 2 })).response.status).toBe(200);
  const newProof = newGuest.jar.get("shaaj_guest_cart")!;
  account.jar.set("shaaj_guest_cart", newProof);
  const explicitKey = randomUUID();
  const explicit = await account.request("/api/v1/cart/merge", "POST", undefined, true, explicitKey);
  expect(explicit.response.status).toBe(200);
  const explicitResult = await explicit.response.json();
  expect(explicitResult.lines.find((line: { variantId: string }) => line.variantId === variantId)).toMatchObject({ quantity: 1003, available: false });
  const explicitRetry = await account.request("/api/v1/cart/merge", "POST", undefined, true, explicitKey);
  expect(await explicitRetry.response.json()).toEqual(explicitResult);
  account.jar.set("shaaj_guest_cart", proof!);
  expect((await account.request("/api/v1/cart/merge", "POST", undefined, true, explicitKey)).response.status).toBe(409);
  const otherEmail = `other-merge-${token}@example.test`;
  await prisma.user.create({ data: { email: otherEmail, kind: "CUSTOMER", status: "ACTIVE", verifiedAt: new Date(), passwordHash: await hashPassword(password), customer: { create: { name: "Other customer", phone: "+8801700000001", locale: "en", preferences: {} } } } });
  const other = browser(webOrigin);
  await other.getCsrf();
  expect((await other.request("login", "POST", { email: otherEmail, password })).response.status).toBe(200);
  await other.getCsrf();
  other.jar.set("shaaj_guest_cart", proof!);
  expect((await other.request("/api/v1/cart/merge", "POST", undefined, true, randomUUID())).response.status).toBe(403);
});

test("wishlist isolates customer favorites, handles retries, and lists visible products", async () => {
  async function createProduct(name: string, status: string) {
    const token = randomUUID();
    const media = await prisma.media.create({
      data: { objectKey: `wishlist/${token}`, mime: "image/webp", bytes: 10, altText: name, variants: [] },
    });
    return prisma.product.create({
      data: {
        slug: `wishlist-${token}`, status, publishedAt: new Date(),
        names: { en: name }, descriptions: {}, details: {},
        media: { create: { mediaId: media.id, position: 1 } },
        variants: {
          create: { sku: `WISH-${token.toUpperCase()}`, options: { size: "M", color: "Blue" }, price: { create: { regular: 1000n } } },
        },
      },
    });
  }
  const firstProduct = await createProduct("Favorite shirt", "published");
  const secondProduct = await createProduct("Favorite jacket", "published");
  const draft = await createProduct("Draft garment", "draft");
  const wishlist = "/api/v1/me/wishlist";
  const firstPath = `${wishlist}/${firstProduct.id}`;
  const secondPath = `${wishlist}/${secondProduct.id}`;
  const otherEmail = `wishlist-${randomUUID()}@example.test`;
  await prisma.user.create({
    data: {
      email: otherEmail, kind: "CUSTOMER", status: "ACTIVE", verifiedAt: new Date(),
      passwordHash: await hashPassword(password),
      customer: { create: { name: "Other Customer", phone: "+8801700000001", locale: "en", preferences: {} } },
    },
  });

  expect((await browser(webOrigin).request(wishlist, "GET")).response.status).toBe(403);
  expect((await browser(adminOrigin).request(wishlist, "GET")).response.status).toBe(403);
  const owner = browser(webOrigin);
  const other = browser(webOrigin);
  for (const [client, email] of [[owner, customerEmail], [other, otherEmail]] as const) {
    await client.getCsrf();
    expect((await client.request("login", "POST", { email, password })).response.status).toBe(200);
    await client.getCsrf();
  }

  expect((await owner.request(firstPath, "PUT", undefined, false)).response.status).toBe(403);
  expect((await owner.request(`${wishlist}/${draft.id}`, "PUT")).response.status).toBe(404);
  expect((await owner.request(`${wishlist}/bad-id`, "PUT")).response.status).toBe(400);
  expect((await owner.request(`${wishlist}?limit=0`, "GET")).response.status).toBe(400);
  const duplicates = await Promise.all([owner.request(firstPath, "PUT"), owner.request(firstPath, "PUT")]);
  for (const { response } of duplicates) {
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ productId: firstProduct.id });
  }
  expect(await prisma.wishlist.count({ where: { productId: firstProduct.id } })).toBe(1);
  expect((await owner.request(secondPath, "PUT")).response.status).toBe(200);
  expect((await other.request(firstPath, "DELETE")).response.status).toBe(200);
  const otherList = await other.request(wishlist, "GET");
  expect(await otherList.response.json()).toEqual({ items: [], page: 1, limit: 20, total: 0 });

  const firstPage = await owner.request(`${wishlist}?limit=1`, "GET");
  expect(firstPage.response.headers.get("Cache-Control")).toBe("no-store");
  expect(await firstPage.response.json()).toEqual({
    items: [{ productId: secondProduct.id, name: "Favorite jacket", slug: secondProduct.slug }],
    page: 1, limit: 1, total: 2,
  });
  const secondPage = await owner.request(`${wishlist}?page=2&limit=1`, "GET");
  expect(await secondPage.response.json()).toEqual({
    items: [{ productId: firstProduct.id, name: "Favorite shirt", slug: firstProduct.slug }],
    page: 2, limit: 1, total: 2,
  });

  await prisma.product.update({ where: { id: secondProduct.id }, data: { status: "draft" } });
  expect((await owner.request(secondPath, "PUT")).response.status).toBe(404);
  expect(await (await owner.request(wishlist, "GET")).response.json()).toMatchObject({ total: 1 });
  expect((await owner.request(secondPath, "DELETE", undefined, false)).response.status).toBe(403);
  for (const path of [secondPath, secondPath, firstPath]) {
    const { response } = await owner.request(path, "DELETE");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ message: "Request accepted" });
  }
  expect(await prisma.wishlist.count({ where: { productId: { in: [firstProduct.id, secondProduct.id] } } })).toBe(0);
});

test("checkout quote prices only the owned basket and snapshots eligible delivery", async () => {
  const token = randomUUID();
  const division = await prisma.location.create({ data: { code: "94", level: "division", name: "Quote division" } });
  const district = await prisma.location.create({
    data: { code: "9401", level: "district", name: "Quote district", parentId: division.id, parentCode: division.code },
  });
  const zone = await prisma.zone.create({
    data: { name: "Quote zone", active: true, locations: { create: { locationId: division.id } } },
  });
  const method = await prisma.shippingMethod.create({
    data: { zoneId: zone.id, carrier: "Manual", name: "Standard", fee: 6000n, active: true },
  });
  const media = await prisma.media.create({
    data: { objectKey: `quote/${token}`, mime: "image/webp", bytes: 10, altText: "Quote shirt", variants: [] },
  });
  const product = await prisma.product.create({
    data: {
      slug: `quote-${token}`, status: "published", publishedAt: new Date(), names: { en: "Quote shirt" },
      descriptions: {}, details: {}, media: { create: { mediaId: media.id, position: 1 } },
      variants: { create: {
        sku: `QUOTE-${token.toUpperCase()}`, options: { size: "M", color: "Blue" },
        price: { create: { regular: 55_000n, sale: 50_000n, startsAt: new Date(Date.now() - 60_000), endsAt: new Date(Date.now() + 60_000) } },
      } },
    },
    include: { variants: true },
  });
  const variantId = product.variants[0].id;
  const warehouse = await prisma.warehouse.create({
    data: { code: `QUOTE-${token}`, name: "Quote warehouse", active: true },
  });
  const stock = await prisma.stock.create({ data: { warehouseId: warehouse.id, variantId, onHand: 4 } });
  const guest = browser(webOrigin);
  const outsider = browser(webOrigin);
  const itemPath = `/api/v1/cart/items/${variantId}`;
  const quotePath = "/api/v1/checkout/quotes";
  const address = { locationId: district.id, recipient: "Asha", street: "Road 4", phone: "+8801700000000" };
  const input = { address, methodId: method.id };
  const key = randomUUID();
  await guest.getCsrf();
  await outsider.getCsrf();
  expect((await outsider.request(quotePath, "POST", input, true, key)).response.status).toBe(403);
  const item = await guest.request(itemPath, "PUT", { quantity: 2 });
  expect(item.response.status).toBe(200);
  const cartId = (await item.response.json()).id;
  expect((await guest.request(quotePath, "POST", input, false, key)).response.status).toBe(403);
  expect((await guest.request(quotePath, "POST", input)).response.status).toBe(400);
  expect((await guest.request(quotePath, "POST", { ...input, methodId: randomUUID() }, true, key)).response.status).toBe(409);

  const [first, retry] = await Promise.all([
    guest.request(quotePath, "POST", input, true, key),
    guest.request(quotePath, "POST", input, true, key),
  ]);
  expect(first.response.status).toBe(200);
  expect(first.response.headers.get("Cache-Control")).toBe("no-store");
  const quote = await first.response.json();
  expect(quote).toMatchObject({ subtotal: 100_000, tax: 2000, discount: 0, fee: 6000, total: 108_000, methods: ["cod"] });
  expect(await retry.response.json()).toEqual(quote);
  expect(await prisma.quote.count({ where: { cartId } })).toBe(1);
  expect(await prisma.quote.findUniqueOrThrow({ where: { id: quote.id } })).toMatchObject({
    cartId, address, total: 108_000n,
    breakdown: { taxPolicy: { rateBp: 200, rounding: "half-up" }, lines: [{ variantId, quantity: 2, unitPrice: 50_000, tax: 2000 }] },
  });
  expect((await prisma.stock.findUniqueOrThrow({ where: { id: stock.id } })).reserved).toBe(0);
  expect((await guest.request(quotePath, "POST", { ...input, address: { ...address, street: "Road 5" } }, true, key)).response.status).toBe(409);

  const owner = { guestHash: guestProofHash(guest.jar.get("shaaj_guest_cart")!) };
  const checkQuote = () => prisma.$transaction((tx) => requireFreshCheckoutQuote(tx, owner, quote.id, checkoutPolicy));
  await expect(checkQuote()).resolves.toMatchObject({ quote: { id: quote.id, total: 108_000n } });
  await expect(prisma.$transaction((tx) => requireFreshCheckoutQuote(
    tx, { guestHash: guestProofHash(randomUUID()) }, quote.id, checkoutPolicy,
  ))).rejects.toMatchObject({ status: 403 });
  await prisma.price.update({ where: { variantId }, data: { sale: 51_000n } });
  await expect(checkQuote()).rejects.toMatchObject({ status: 409 });
  await prisma.price.update({ where: { variantId }, data: { sale: 50_000n } });
  await prisma.shippingMethod.update({ where: { id: method.id }, data: { fee: 7000n } });
  await expect(checkQuote()).rejects.toMatchObject({ status: 409 });
  await prisma.shippingMethod.update({ where: { id: method.id }, data: { fee: 6000n } });
  await prisma.stock.update({ where: { id: stock.id }, data: { reserved: 3 } });
  await expect(checkQuote()).rejects.toMatchObject({ status: 409 });
  expect((await guest.request(quotePath, "POST", input, true, randomUUID())).response.status).toBe(409);
  await prisma.stock.update({ where: { id: stock.id }, data: { reserved: 0 } });
  await prisma.zone.update({ where: { id: zone.id }, data: { active: false } });
  expect((await guest.request(quotePath, "POST", input, true, randomUUID())).response.status).toBe(409);
  await prisma.zone.update({ where: { id: zone.id }, data: { active: true } });
  await prisma.quote.update({ where: { id: quote.id }, data: { expiresAt: new Date(0) } });
  await expect(checkQuote()).rejects.toMatchObject({ status: 409 });
  expect((await guest.request(itemPath, "PUT", { quantity: 3 })).response.status).toBe(200);
  expect((await guest.request(quotePath, "POST", input, true, randomUUID())).response.status).toBe(409);

  const email = `quote-${token}@example.test`;
  const user = await prisma.user.create({
    data: {
      email, kind: "CUSTOMER", status: "ACTIVE", verifiedAt: new Date(),
      passwordHash: await hashPassword(password),
      customer: { create: { name: "Quote customer", phone: address.phone, locale: "en", preferences: {} } },
    },
    include: { customer: true },
  });
  const saved = await prisma.address.create({ data: { ...address, customerId: user.customer!.id, kind: "shipping" } });
  const savedInput = { addressId: saved.id, methodId: method.id };
  expect((await guest.request(quotePath, "POST", savedInput, true, randomUUID())).response.status).toBe(403);
  const account = browser(webOrigin);
  await account.getCsrf();
  expect((await account.request("login", "POST", { email, password })).response.status).toBe(200);
  await account.getCsrf();
  expect((await account.request(itemPath, "PUT", { quantity: 1 })).response.status).toBe(200);
  const savedQuote = await account.request(quotePath, "POST", savedInput, true, randomUUID());
  expect(savedQuote.response.status).toBe(200);
  expect(await savedQuote.response.json()).toMatchObject({ subtotal: 50_000, total: 57_000 });

  const code = `QUOTE-${token.toUpperCase()}`;
  const coupon = await prisma.coupon.create({
    data: { code, maxUses: 1, startsAt: new Date(Date.now() - 60_000), endsAt: new Date(Date.now() + 60_000),
      rules: { percent: 10, minimumSubtotal: 50_000 },
    },
  });
  const discountedInput = { ...savedInput, couponCode: code.toLowerCase() };
  const saleQuote = await account.request(quotePath, "POST", discountedInput, true, randomUUID());
  expect(await saleQuote.response.json()).toMatchObject({ discount: 0, coupon: { code, applied: false } });

  const regular = await prisma.variant.create({
    data: {
      productId: product.id, sku: `REGULAR-${token.toUpperCase()}`, options: { size: "L", color: "Blue" },
      price: { create: { regular: 50_000n } },
      stock: { create: { warehouseId: warehouse.id, onHand: 2 } },
    },
  });
  expect((await account.request(`/api/v1/cart/items/${regular.id}`, "PUT", { quantity: 1 })).response.status).toBe(200);
  const couponQuote = await account.request(quotePath, "POST", discountedInput, true, randomUUID());
  expect(couponQuote.response.status).toBe(200);
  const withCoupon = await couponQuote.response.json();
  expect(withCoupon).toMatchObject({
    subtotal: 100_000, discount: 5000, tax: 1900, fee: 6000, total: 102_900,
    coupon: { code, applied: true },
  });
  expect(await prisma.quote.findUniqueOrThrow({ where: { id: withCoupon.id } })).toMatchObject({
    couponId: coupon.id,
    breakdown: { lines: expect.arrayContaining([
      expect.objectContaining({ variantId, discount: 0, tax: 1000 }),
      expect.objectContaining({ variantId: regular.id, discount: 5000, tax: 900 }),
    ]) },
  });
  expect(await prisma.redemption.count({ where: { couponId: coupon.id } })).toBe(0);
  const order = await prisma.order.create({ data: { number: code, status: "confirmed" } });
  const redemption = await prisma.redemption.create({
    data: { couponId: coupon.id, orderId: order.id, status: "committed" },
  });
  const capped = await account.request(quotePath, "POST", discountedInput, true, randomUUID());
  expect(await capped.response.json()).toMatchObject({ discount: 0, coupon: { code, applied: false } });
  await prisma.redemption.update({ where: { id: redemption.id }, data: { status: "released" } });
  const released = await account.request(quotePath, "POST", discountedInput, true, randomUUID());
  expect(await released.response.json()).toMatchObject({ discount: 5000, coupon: { code, applied: true } });
  await prisma.coupon.update({ where: { id: coupon.id }, data: { endsAt: new Date() } });
  const expired = await account.request(quotePath, "POST", discountedInput, true, randomUUID());
  expect(await expired.response.json()).toMatchObject({ discount: 0, coupon: { code, applied: false } });
  await expect(prisma.$transaction((tx) => requireFreshCheckoutQuote(
    tx, { customerId: user.customer!.id }, withCoupon.id, checkoutPolicy,
  ))).rejects.toMatchObject({ status: 409 });
});

test("order placement atomically consumes a fresh quote, holds the last unit, and replays once", async () => {
  const token = randomUUID();
  const location = await prisma.location.create({ data: { code: "95", level: "division", name: "Order division" } });
  const zone = await prisma.zone.create({
    data: { name: "Order zone", active: true, locations: { create: { locationId: location.id } } },
  });
  const method = await prisma.shippingMethod.create({
    data: { zoneId: zone.id, carrier: "Manual", name: "Standard", fee: 5000n, active: true },
  });
  const media = await prisma.media.create({
    data: { objectKey: `orders/${token}`, mime: "image/webp", bytes: 10, altText: "Order shirt", variants: [] },
  });
  const product = await prisma.product.create({
    data: {
      slug: `order-${token}`, status: "published", publishedAt: new Date(), names: { en: "Order shirt" },
      descriptions: {}, details: {}, media: { create: { mediaId: media.id, position: 1 } },
      variants: { create: {
        sku: `ORDER-${token.toUpperCase()}`, options: { size: "M", color: "Blue" }, price: { create: { regular: 20_000n } },
      } },
    },
    include: { variants: true },
  });
  const variantId = product.variants[0].id;
  const warehouse = await prisma.warehouse.create({ data: { code: `ORDER-${token}`, name: "Order warehouse", active: true } });
  const stock = await prisma.stock.create({ data: { warehouseId: warehouse.id, variantId, onHand: 1 } });
  const address = { locationId: location.id, recipient: "Asha", street: "Road 4", phone: "+8801700000000" };
  const path = "/api/v1/orders";
  async function quoteForGuest(couponCode?: string) {
    const client = browser(webOrigin);
    await client.getCsrf();
    expect((await client.request(`/api/v1/cart/items/${variantId}`, "PUT", { quantity: 1 })).response.status).toBe(200);
    const { response } = await client.request("/api/v1/checkout/quotes", "POST",
      { address, methodId: method.id, couponCode }, true, randomUUID());
    expect(response.status).toBe(200);
    const quote = await response.json();
    return { client, input: { quoteId: quote.id as string, provider: "cod" }, key: randomUUID() };
  }

  const [first, second] = await Promise.all([quoteForGuest(), quoteForGuest()]);
  expect((await second.client.request(path, "POST", first.input, true, randomUUID())).response.status).toBe(403);
  expect((await first.client.request(path, "POST", { ...first.input, provider: "bkash" }, true, randomUUID())).response.status).toBe(409);
  expect((await first.client.request(path, "POST", first.input, false, first.key)).response.status).toBe(403);
  await prisma.price.update({ where: { variantId }, data: { regular: 21_000n } });
  expect((await first.client.request(path, "POST", first.input, true, first.key)).response.status).toBe(409);
  expect(await prisma.order.count({ where: { quoteId: first.input.quoteId } })).toBe(0);
  await prisma.price.update({ where: { variantId }, data: { regular: 20_000n } });

  const contenders = [first, second];
  const results = await Promise.all(contenders.map(async ({ client, input, key }) =>
    (await client.request(path, "POST", input, true, key)).response));
  expect(results.map(({ status }) => status).sort()).toEqual([200, 409]);
  const winnerIndex = results.findIndex(({ status }) => status === 200);
  const winner = contenders[winnerIndex];
  const order = await results[winnerIndex].json();
  expect(order).toMatchObject({ status: "confirmed", total: 25_400, riskStatus: "pending" });
  expect(await prisma.riskReview.count({ where: { orderId: order.id } })).toBe(1);
  const replay = await winner.client.request(path, "POST", winner.input, true, winner.key);
  expect(await replay.response.json()).toEqual(order);
  expect((await winner.client.request(path, "POST", winner.input, true, randomUUID())).response.status).toBe(409);
  expect(await prisma.order.count({ where: { quoteId: { in: contenders.map(({ input }) => input.quoteId) } } })).toBe(1);
  expect(await prisma.order.findUniqueOrThrow({
    where: { id: order.id },
    include: { lines: { include: { reservations: true } }, events: true, quote: { include: { cart: true } }, payments: true },
  })).toMatchObject({
    paymentMethod: "cod", address, expiresAt: null, total: 25_400n,
    quote: { cart: { status: "converted" } },
    lines: [{ variantId, sku: product.variants[0].sku, name: "Order shirt", unitPrice: 20_000n, tax: 400n,
      options: { size: "M", color: "Blue" }, reservations: [{ stockId: stock.id, status: "active", quantity: 1, expiresAt: null }],
    }],
    events: [{ status: "confirmed" }],
    payments: [{ provider: "cod", reference: order.id, amount: 25_400n, currency: "BDT",
      status: "pending", verifiedAt: null, collectedAt: null }],
  });
  expect((await prisma.stock.findUniqueOrThrow({ where: { id: stock.id } })).reserved).toBe(1);

  await prisma.stock.update({ where: { id: stock.id }, data: { onHand: 3 } });
  const coupon = await prisma.coupon.create({
    data: {
      code: `ORDER-${token.toUpperCase()}`, maxUses: 1, rules: { percent: 10 },
      startsAt: new Date(Date.now() - 5000), endsAt: new Date(Date.now() + 60_000),
    },
  });
  const discounted = await Promise.all([quoteForGuest(coupon.code), quoteForGuest(coupon.code)]);
  const couponResults = await Promise.all(discounted.map(async ({ client, input, key }) =>
    (await client.request(path, "POST", input, true, key)).response));
  expect(couponResults.map(({ status }) => status).sort()).toEqual([200, 409]);
  expect(await prisma.redemption.count({ where: { couponId: coupon.id, status: "committed" } })).toBe(1);
  expect((await prisma.stock.findUniqueOrThrow({ where: { id: stock.id } })).reserved).toBe(2);

  const receiptPath = `${path}/${order.id}`;
  const invoicePath = `${receiptPath}/invoice`;
  expect(replay.cookies.find((cookie) => cookie?.name === "shaaj_guest_receipt")).toMatchObject({
    httpOnly: true, secure: true, path: receiptPath,
  });
  const cookie = winner.client.jar.get("shaaj_guest_receipt")!;
  const stranger = browser(webOrigin);
  expect((await stranger.request(receiptPath, "GET")).response.status).toBe(403);
  expect((await stranger.request(invoicePath, "GET")).response.status).toBe(403);
  stranger.jar.set("shaaj_guest_cart", winner.client.jar.get("shaaj_guest_cart")!);
  expect((await stranger.request(receiptPath, "GET")).response.status).toBe(404);
  expect((await stranger.request(invoicePath, "GET")).response.status).toBe(404);
  await prisma.order.update({ where: { id: order.id }, data: { scopedGuestReceipt: false } });
  const legacyReader = browser(webOrigin);
  legacyReader.jar.set("shaaj_guest_cart", winner.client.jar.get("shaaj_guest_cart")!);
  const legacyReceipt = await legacyReader.request(receiptPath, "GET");
  const legacyInvoice = await stranger.request(invoicePath, "GET");
  for (const result of [legacyReceipt, legacyInvoice]) {
    expect(result.response.status).toBe(200);
    expect(result.cookies.find((entry) => entry?.name === "shaaj_guest_receipt")).toMatchObject({ path: receiptPath });
  }
  await prisma.order.update({ where: { id: order.id }, data: { scopedGuestReceipt: true } });

  winner.client.jar.delete("shaaj_guest_cart");
  const guestReceipt = await winner.client.request(receiptPath, "GET");
  expect(guestReceipt.response.status).toBe(200);
  expect(guestReceipt.response.headers.get("Cache-Control")).toBe("no-store");
  const payment = await prisma.payment.findUniqueOrThrow({
    where: { provider_reference: { provider: "cod", reference: order.id } },
  });
  expect(await guestReceipt.response.json()).toEqual({
    id: order.id, orderNumber: order.orderNumber, status: "confirmed", total: 25_400,
    lines: [{ id: expect.any(String), variantId, quantity: 1, unitPrice: 20_000 }],
    events: [{ status: "confirmed", createdAt: expect.any(String) }], tracking: null,
    payment: { id: payment.id, provider: "cod", status: "pending", amount: 25_400, currency: "BDT" },
  });
  expect((await stranger.request(`${path}/${randomUUID()}`, "GET")).response.status).toBe(404);
  const history = "/api/v1/me/orders";
  expect((await winner.client.request(history, "GET")).response.status).toBe(403);

  const email = `order-${token}@example.test`;
  await prisma.user.create({
    data: {
      email, kind: "CUSTOMER", status: "ACTIVE", verifiedAt: new Date(), passwordHash: await hashPassword(password),
      customer: { create: { name: "Order customer", phone: address.phone, locale: "en", preferences: {} } },
    },
  });
  const account = browser(webOrigin);
  const otherAccount = browser(webOrigin);
  for (const [client, identity] of [[account, email], [otherAccount, customerEmail]] as const) {
    await client.getCsrf();
    expect((await client.request("login", "POST", { email: identity, password })).response.status).toBe(200);
    await client.getCsrf();
  }
  expect((await account.request(`/api/v1/cart/items/${variantId}`, "PUT", { quantity: 1 })).response.status).toBe(200);
  const customerQuote = await account.request("/api/v1/checkout/quotes", "POST", { address, methodId: method.id }, true, randomUUID());
  expect(customerQuote.response.status).toBe(200);
  const customerPlacement = await account.request(path, "POST", {
    quoteId: (await customerQuote.response.json()).id, provider: "cod",
  }, true, randomUUID());
  expect(customerPlacement.response.status).toBe(200);
  const customerOrder = await customerPlacement.response.json();
  const customerReceiptPath = `${path}/${customerOrder.id}`;
  expect((await account.request(customerReceiptPath, "GET")).response.status).toBe(200);
  expect((await otherAccount.request(customerReceiptPath, "GET")).response.status).toBe(404);
  expect((await otherAccount.request(`${customerReceiptPath}/invoice`, "GET")).response.status).toBe(404);
  expect((await otherAccount.request(receiptPath, "GET")).response.status).toBe(404);
  winner.client.jar.set("shaaj_guest_receipt", cookie);
  expect((await winner.client.request(customerReceiptPath, "GET")).response.status).toBe(403);
  const page = await account.request(`${history}?limit=1`, "GET");
  expect(await page.response.json()).toEqual({
    items: [{ id: customerOrder.id, orderNumber: customerOrder.orderNumber, status: "confirmed", total: 25_400 }],
    page: 1, limit: 1, total: 1,
  });
  expect(await (await otherAccount.request(history, "GET")).response.json()).toEqual({ items: [], page: 1, limit: 20, total: 0 });

  const staffDetailPath = `/api/v1/admin/orders/${order.id}`;
  const staffInvoicePath = `${staffDetailPath}/invoice`;
  const staff = await signInStaff(bootstrapStaff());
  expect((await staff.request(staffDetailPath, "GET")).response.status).toBe(403);
  expect((await staff.request(staffInvoicePath, "GET")).response.status).toBe(403);
  expect((await account.request(staffInvoicePath, "GET")).response.status).toBe(403);
  const readerEmail = bootstrapStaff();
  const readerRole = await prisma.role.create({ data: { name: `Order reader ${token}` } });
  await prisma.user.update({ where: { email: readerEmail }, data: { roles: { create: { roleId: readerRole.id } } } });
  execFileSync(process.execPath, ["prisma/seeds/orders.seed.ts"], {
    encoding: "utf8", env: { ...process.env, DATABASE_URL: connectionString, ORDERS_READER_ROLE: readerRole.name },
  });
  const reader = await signInStaff(readerEmail);
  expect((await reader.request("/api/v1/admin/orders/invalid/invoice", "GET")).response.status).toBe(400);
  expect((await reader.request(`/api/v1/admin/orders/${randomUUID()}/invoice`, "GET")).response.status).toBe(404);
  expect((await winner.client.request(`${path}/invalid/invoice`, "GET")).response.status).toBe(400);
  expect((await winner.client.request(`${customerReceiptPath}/invoice`, "GET")).response.status).toBe(403);
  expect((await account.request(`${customerReceiptPath}/invoice`, "GET")).response.status).toBe(200);

  await prisma.price.update({ where: { variantId }, data: { regular: 27_000n } });
  await prisma.product.update({ where: { id: product.id }, data: { names: { en: "Renamed shirt" } } });
  await prisma.shippingMethod.update({ where: { id: method.id }, data: { fee: 6000n } });
  await prisma.quote.update({ where: { id: winner.input.quoteId }, data: { address: { ...address, street: "Changed street" } } });
  const invoice = {
    orderNumber: order.orderNumber, address,
    lines: [{ variantId, quantity: 1, unitPrice: 20_000, name: "Order shirt", sku: product.variants[0].sku }],
    subtotal: 20_000, discount: 0, tax: 400, fee: 5000, total: 25_400,
  };
  for (const result of [
    await winner.client.request(invoicePath, "GET"),
    await reader.request(staffInvoicePath, "GET"),
  ]) {
    expect(result.response.status).toBe(200);
    expect(result.response.headers.get("Cache-Control")).toBe("no-store");
    expect(await result.response.json()).toEqual(invoice);
  }

  const confirmed = await prisma.orderEvent.findFirstOrThrow({ where: { orderId: order.id, status: "confirmed" } });
  const packedAt = new Date(confirmed.createdAt.getTime() + 1000);
  const deliveredAt = new Date(confirmed.createdAt.getTime() + 2000);
  await prisma.order.update({
    where: { id: order.id },
    data: { status: "delivered", events: { create: [
      { status: "delivered", createdAt: deliveredAt, reason: "Internal delivery reason" },
      { status: "packed", createdAt: packedAt, reason: "Internal packing reason" },
    ] } },
  });
  const events = [
    { status: "confirmed", createdAt: confirmed.createdAt.toISOString() },
    { status: "packed", createdAt: packedAt.toISOString() },
    { status: "delivered", createdAt: deliveredAt.toISOString() },
  ];
  const shopperDetail = await winner.client.request(receiptPath, "GET");
  const staffDetail = await reader.request(staffDetailPath, "GET");
  for (const result of [shopperDetail, staffDetail]) {
    expect(result.response.status).toBe(200);
    const detail = await result.response.json();
    expect(detail.status).toBe("delivered");
    expect(detail.events).toEqual(events);
  }
  expect(await (await reader.request(staffInvoicePath, "GET")).response.json()).toEqual(invoice);

  for (const status of ["awaiting_payment", "cancelled"]) {
    await prisma.order.update({ where: { id: order.id }, data: { status } });
    expect((await reader.request(staffInvoicePath, "GET")).response.status).toBe(404);
  }
  await prisma.order.update({
    where: { id: order.id },
    data: { status: "confirmed", lines: { updateMany: { where: { variantId }, data: { unitPrice: null } } } },
  });
  expect((await reader.request(staffInvoicePath, "GET")).response.status).toBe(404);
});

test("shopper and staff cancel COD orders once and preserve holds after dispatch or booking", async () => {
  const token = randomUUID();
  const location = await prisma.location.create({ data: { code: "92", level: "division", name: "Cancellation division" } });
  const method = await prisma.shippingMethod.create({
    data: {
      carrier: "Manual", name: "Cancellation fixture", fee: 0n, active: true,
      zone: { create: { name: "Cancellation zone", active: true, locations: { create: { locationId: location.id } } } },
    },
  });
  const media = await prisma.media.create({
    data: { objectKey: `cancel/${token}`, mime: "image/webp", bytes: 10, altText: "Shirt", variants: [] },
  });
  const product = await prisma.product.create({
    data: {
      slug: `cancel-${token}`, status: "published", publishedAt: new Date(), names: { en: "Shirt" },
      descriptions: {}, details: {}, media: { create: { mediaId: media.id, position: 1 } },
      variants: { create: { sku: `CANCEL-${token.toUpperCase()}`, options: { size: "M", color: "Blue" },
        price: { create: { regular: 20_000n } } } },
    },
    select: { variants: { select: { id: true } } },
  });
  const variantId = product.variants[0].id;
  const warehouse = await prisma.warehouse.create({ data: { code: `CANCEL-${token}`, name: "Cancellation warehouse", active: true } });
  const stock = await prisma.stock.create({ data: { warehouseId: warehouse.id, variantId, onHand: 3 } });
  const coupon = await prisma.coupon.create({
    data: { code: `CANCEL-${token.toUpperCase()}`, maxUses: 1, rules: { percent: 10 },
      startsAt: new Date(Date.now() - 5000), endsAt: new Date(Date.now() + 60_000) },
  });
  const address = { locationId: location.id, recipient: "Asha", street: "Road 4", phone: "+8801700000000" };
  async function place(client: ReturnType<typeof browser>, couponCode?: string) {
    await client.getCsrf();
    expect((await client.request(`/api/v1/cart/items/${variantId}`, "PUT", { quantity: 1 })).response.status).toBe(200);
    const quote = await client.request("/api/v1/checkout/quotes", "POST",
      { address, methodId: method.id, couponCode }, true, randomUUID());
    expect(quote.response.status).toBe(200);
    const placement = await client.request("/api/v1/orders", "POST",
      { quoteId: (await quote.response.json()).id, provider: "cod" }, true, randomUUID());
    expect(placement.response.status).toBe(200);
    return (await placement.response.json()).id as string;
  }

  const guest = browser(webOrigin);
  const shopperId = await place(guest, coupon.code);
  const cancelPath = `/api/v1/orders/${shopperId}/cancel`;
  const preflight = await fetch(new URL(cancelPath, authUrl), {
    method: "OPTIONS",
    headers: {
      Origin: webOrigin, "Access-Control-Request-Method": "POST",
      "Access-Control-Request-Headers": "Content-Type, X-CSRF-Token, Idempotency-Key",
    },
  });
  expect(preflight.status).toBe(204);
  expect(preflight.headers.get("Access-Control-Allow-Origin")).toBe(webOrigin);
  const body = { reason: "Wrong size" };
  const key = randomUUID();
  expect((await guest.request(cancelPath, "POST", body, false, key)).response.status).toBe(403);
  expect((await guest.request(cancelPath, "POST", body)).response.status).toBe(400);
  const stranger = browser(webOrigin);
  await stranger.getCsrf();
  expect((await stranger.request(cancelPath, "POST", body, true, key)).response.status).toBe(403);
  guest.jar.delete("shaaj_guest_cart");
  const cancellations = await Promise.all([1, 2].map(() => guest.request(cancelPath, "POST", body, true, key)));
  for (const { response } of cancellations) {
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ message: "Request accepted" });
  }
  expect((await guest.request(cancelPath, "POST", { reason: "Changed my mind" }, true, key)).response.status).toBe(409);
  expect((await guest.request(cancelPath, "POST", body, true, randomUUID())).response.status).toBe(409);
  expect(await prisma.stock.findUniqueOrThrow({ where: { id: stock.id } })).toMatchObject({ onHand: 3, reserved: 0 });
  expect(await prisma.reservation.findMany({ where: { line: { orderId: shopperId } }, select: { status: true } }))
    .toEqual([{ status: "released" }]);
  expect(await prisma.redemption.findUnique({ where: { orderId: shopperId } })).toMatchObject({ status: "released" });
  expect(await prisma.payment.findMany({
    where: { orderId: shopperId }, select: { status: true, amount: true, verifiedAt: true, collectedAt: true },
  })).toEqual([{ status: "void", amount: 18_360n, verifiedAt: null, collectedAt: null }]);
  const cancelled = await guest.request(`/api/v1/orders/${shopperId}`, "GET");
  expect(await cancelled.response.json()).toMatchObject({ payment: { status: "void", amount: 18_360 } });
  expect(await prisma.orderEvent.count({ where: { orderId: shopperId, status: "cancelled", reason: body.reason } })).toBe(1);

  const buyerEmail = `cancel-${token}@example.test`;
  await prisma.user.create({
    data: {
      email: buyerEmail, kind: "CUSTOMER", status: "ACTIVE", verifiedAt: new Date(), passwordHash: await hashPassword(password),
      customer: { create: { name: "Cancellation buyer", phone: address.phone, locale: "en", preferences: {} } },
    },
  });
  const customer = browser(webOrigin);
  await customer.getCsrf();
  expect((await customer.request("login", "POST", { email: buyerEmail, password })).response.status).toBe(200);
  const dispatchedId = await place(customer, coupon.code);
  expect(await prisma.notification.count({ where: { eventKey: { endsWith: `order.placed:${dispatchedId}` }, channel: "in_app" } })).toBe(1);
  expect(await prisma.notification.count({ where: { eventKey: { endsWith: `order.placed:${shopperId}` } } })).toBe(0);
  expect(await prisma.redemption.findUnique({ where: { orderId: dispatchedId } })).toMatchObject({ status: "committed" });
  await prisma.order.update({ where: { id: dispatchedId }, data: { status: "dispatched" } });
  const dispatchedPath = `/api/v1/orders/${dispatchedId}/cancel`;
  expect((await customer.request(dispatchedPath, "POST", body, true, randomUUID())).response.status).toBe(409);
  expect((await prisma.order.findUniqueOrThrow({ where: { id: dispatchedId } })).status).toBe("dispatched");
  expect(await prisma.payment.findFirst({ where: { orderId: dispatchedId } })).toMatchObject({ status: "pending" });
  expect(await prisma.orderEvent.count({ where: { orderId: dispatchedId, status: "cancelled" } })).toBe(0);

  const staffOrderId = await place(browser(webOrigin));
  const staffPath = `/api/v1/admin/orders/${staffOrderId}/actions`;
  const staffBody = { action: "cancel", reason: "Order duplicate" };
  const noGrant = await signInStaff(bootstrapStaff());
  expect((await noGrant.request(staffPath, "POST", staffBody, true, randomUUID())).response.status).toBe(403);
  const operatorEmail = bootstrapStaff();
  const role = await prisma.role.create({ data: { name: `Cancellation operator ${token}` } });
  const operatorUser = await prisma.user.update({ where: { email: operatorEmail }, data: { roles: { create: { roleId: role.id } } } });
  execFileSync(process.execPath, ["prisma/seeds/order-transitions.seed.ts"], {
    encoding: "utf8", env: { ...process.env, DATABASE_URL: connectionString, ORDERS_OPERATOR_ROLE: role.name },
  });
  const operator = await signInStaff(operatorEmail);
  const staffKey = randomUUID();
  expect((await operator.request(staffPath, "POST", staffBody, false, staffKey)).response.status).toBe(403);
  const shipment = await prisma.shipment.create({ data: { orderId: staffOrderId, carrier: "Manual", status: "booked" } });
  await prisma.order.update({ where: { id: staffOrderId }, data: { status: "packed" } });
  expect((await operator.request(staffPath, "POST", staffBody, true, staffKey)).response.status).toBe(409);
  expect(await prisma.stock.findUniqueOrThrow({ where: { id: stock.id } })).toMatchObject({ onHand: 3, reserved: 2 });
  await prisma.shipment.update({ where: { id: shipment.id }, data: { status: "cancelled" } });
  const staffPayment = { provider_reference: { provider: "cod", reference: staffOrderId } };
  await prisma.payment.update({ where: staffPayment, data: { status: "review" } });
  expect((await operator.request(staffPath, "POST", staffBody, true, staffKey)).response.status).toBe(409);
  expect((await prisma.payment.findUniqueOrThrow({ where: staffPayment })).status).toBe("review");
  await prisma.payment.update({ where: staffPayment, data: { status: "pending" } });
  for (const { response } of await Promise.all([1, 2].map(() => operator.request(staffPath, "POST", staffBody, true, staffKey)))) {
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ id: staffOrderId, status: "cancelled" });
  }
  expect(await prisma.audit.count({ where: { actorId: operatorUser.id, action: "order.cancel", target: `orders/${staffOrderId}` } }))
    .toBe(1);
  expect((await prisma.payment.findUniqueOrThrow({ where: staffPayment })).status).toBe("void");
  expect(await prisma.stock.findUniqueOrThrow({ where: { id: stock.id } })).toMatchObject({ onHand: 3, reserved: 1 });
});
