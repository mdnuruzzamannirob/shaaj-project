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

test("expense drafts, postings and reversals enforce scoped grants and preserve ledger evidence", async () => {
  const prisma = createPrismaClient(url);
  const key = randomBytes(32);
  const origin = "https://expenses.example.test";
  const server = createApp(prisma, undefined, { origins: new Map([[origin, "STAFF"]]), key, secureCookies: false })
    .listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1`;
  async function staff(codes: string[]) {
    const grants = await Promise.all(codes.map((code) => prisma.permission.upsert({ where: { code }, update: {}, create: { code, description: code } })));
    const role = await prisma.role.create({ data: { name: randomUUID(), permissions: { create: grants.map(({ id }) => ({ permissionId: id })) } } });
    const user = await prisma.user.create({ data: { email: `${randomUUID()}@example.test`, passwordHash: "unused", kind: "STAFF",
      status: "ACTIVE", roles: { create: { roleId: role.id } } } });
    const { session } = await createSession(prisma, user.id);
    const cookies = new Map([["shaaj_staff_access", await signAccessToken(key, user.id, session.id, "STAFF", new Date(Date.now() + 600_000))]]);
    let csrf = "";
    async function request(path: string, method = "GET", body?: object, retry = randomUUID(), proof = true) {
      const headers = new Headers({ Origin: origin, Cookie: [...cookies].map(([name, value]) => `${name}=${value}`).join("; ") });
      if (body) headers.set("Content-Type", "application/json");
      if (proof) headers.set("X-CSRF-Token", csrf);
      if (method !== "GET") headers.set("Idempotency-Key", retry);
      return fetch(base + path, { method, headers, body: body && JSON.stringify(body) });
    }
    const response = await request("/auth/csrf");
    csrf = (await response.json()).csrfToken;
    for (const header of response.headers.getSetCookie()) {
      const cookie = parseSetCookie(header);
      if (cookie?.value) cookies.set(cookie.name, cookie.value);
    }
    return { request, role, user };
  }

  try {
    const editor = await staff(["expenses.read", "expenses.category", "expenses.create", "expenses.update"]);
    const reader = await staff(["expenses.read"]);
    const finance = await staff(["finance.read"]);
    const denied = await staff([]);
    const cats = "/admin/expense-categories";
    const expenses = "/admin/expenses";
    const label = `Packaging ${randomUUID()}`;
    expect((await fetch(base + cats, { method: "OPTIONS", headers: { Origin: origin } })).status).toBe(204);
    expect((await denied.request(cats)).status).toBe(403);
    expect((await reader.request(cats, "POST", { name: label })).status).toBe(403);
    expect((await editor.request(cats, "POST", { name: label }, randomUUID(), false)).status).toBe(403);
    const categoryKey = randomUUID();
    const categories = await Promise.all([editor.request(cats, "POST", { name: label }, categoryKey), editor.request(cats, "POST", { name: label }, categoryKey)]);
    expect(categories.map(({ status }) => status)).toEqual([200, 200]);
    const category = await categories[0].json();
    expect(await categories[1].json()).toEqual(category);
    expect((await editor.request(cats, "POST", { name: label.toUpperCase().replace(" ", "   ") })).status).toBe(409);
    expect((await editor.request(cats, "POST", { name: "Changed input" }, categoryKey)).status).toBe(409);

    const draftInput = { categoryId: category.id, description: "Shipping boxes", reference: randomUUID(),
      amount: "9007199254740993", incurredAt: "2026-01-03" };
    expect((await editor.request(expenses, "POST", { ...draftInput, amount: 0 })).status).toBe(400);
    expect((await reader.request(expenses, "POST", draftInput)).status).toBe(403);
    const draftKey = randomUUID();
    const inserted = await editor.request(expenses, "POST", draftInput, draftKey);
    expect(inserted.status).toBe(200);
    const draft = await inserted.json();
    expect(await (await editor.request(expenses, "POST", draftInput, draftKey)).json()).toEqual(draft);
    expect(await (await reader.request(`${expenses}/${draft.id}`)).json()).toMatchObject({
      categoryId: category.id, amount: draftInput.amount, status: "draft", incurredAt: draftInput.incurredAt,
    });
    expect(await (await reader.request(`${expenses}?categoryId=${category.id}&status=draft&from=2026-01-03&to=2026-01-03`)).json())
      .toMatchObject({ total: 1, items: [{ id: draft.id }] });
    expect((await reader.request(`${expenses}?from=2026-01-04&to=2026-01-03`)).status).toBe(400);
    expect((await reader.request(`${expenses}/${randomUUID()}`)).status).toBe(404);

    const archive = await editor.request(`${cats}/${category.id}`, "PATCH", { active: false });
    expect(archive.status).toBe(200);
    expect(await (await reader.request(`${cats}?active=false&q=${encodeURIComponent(label)}`)).json())
      .toMatchObject({ total: 1, items: [{ id: category.id, active: false }] });
    expect((await editor.request(expenses, "POST", draftInput)).status).toBe(409);
    expect((await editor.request(`${expenses}/${draft.id}`, "PATCH", { amount: 2000 })).status).toBe(200);
    await prisma.expense.update({ where: { id: draft.id }, data: { status: "posted" } });
    expect((await editor.request(`${expenses}/${draft.id}`, "PATCH", { description: "Rewrite" })).status).toBe(409);
    expect(await prisma.financialEvent.count({ where: { eventKey: { contains: draft.id } } })).toBe(0);
    expect(await prisma.audit.count({ where: { actorId: editor.user.id, target: `expenses/${draft.id}` } })).toBe(2);

    const poster = await staff(["expenses.post"]);
    const actionPath = `${expenses}/${draft.id}/actions`;
    const post = { action: "post", reason: "Receipt verified" };
    const reverse = { action: "reverse", reason: "Duplicate supplier receipt" };
    expect((await editor.request(actionPath, "POST", post)).status).toBe(403);
    expect((await poster.request(actionPath, "POST", post, randomUUID(), false)).status).toBe(403);
    expect((await poster.request(actionPath, "POST", { ...reverse, reason: " " })).status).toBe(400);
    expect((await poster.request(actionPath, "POST", reverse)).status).toBe(409);
    await prisma.expense.update({ where: { id: draft.id }, data: { status: "draft" } });

    const postKey = randomUUID();
    const postings = await Promise.all([
      poster.request(actionPath, "POST", post, postKey),
      poster.request(actionPath, "POST", post, postKey),
    ]);
    for (const posting of postings) {
      expect(posting.status).toBe(200);
      expect(await posting.json()).toEqual({ id: draft.id, status: "posted" });
    }
    expect((await poster.request(actionPath, "POST", reverse, postKey)).status).toBe(409);
    const corrections = await Promise.all([
      poster.request(actionPath, "POST", reverse),
      poster.request(actionPath, "POST", reverse),
    ]);
    expect(corrections.map((response) => response.status).sort()).toEqual([200, 409]);
    expect(await prisma.financialEvent.findMany({
      where: { expenseId: draft.id }, orderBy: { kind: "asc" },
      select: { kind: true, amount: true, direction: true },
    })).toEqual([
      { kind: "expense", amount: 2000n, direction: "debit" },
      { kind: "expense_reversal", amount: 2000n, direction: "credit" },
    ]);
    expect(await prisma.audit.findMany({
      where: { actorId: poster.user.id }, orderBy: { action: "asc" }, select: { action: true, reason: true },
    })).toEqual([
      { action: "expense.post", reason: post.reason },
      { action: "expense.reverse", reason: reverse.reason },
    ]);
    expect((await editor.request(`${cats}/${category.id}`, "PATCH", { active: true })).status).toBe(200);
    const replacement = await editor.request(expenses, "POST", { ...draftInput, reversesId: draft.id });
    expect(replacement.status).toBe(200);
    expect(await (await reader.request(`${expenses}/${draft.id}`)).json()).toMatchObject({
      status: "reversed", correction: { id: (await replacement.json()).id, status: "draft" },
    });

    const report = "/admin/finance/expense-report";
    const postingDay = `${report}?from=2001-02-03&to=2001-02-03`;
    const reversalDay = `${report}?from=2001-02-04&to=2001-02-04`;
    // Use the last and first instants of adjacent Asia/Dhaka days.
    await prisma.financialEvent.update({
      where: { eventKey: `expense:${draft.id}:post` },
      data: { amount: 9007199254740993n, recognizedAt: new Date("2001-02-03T17:59:59.999Z") },
    });
    await prisma.financialEvent.update({
      where: { eventKey: `expense:${draft.id}:reverse` },
      data: { amount: 9007199254740993n, recognizedAt: new Date("2001-02-03T18:00:00.000Z") },
    });
    await prisma.expenseCategory.update({ where: { id: category.id }, data: { active: false } });
    expect((await reader.request(postingDay)).status).toBe(403);
    expect((await finance.request(`${report}?from=2001-02-04&to=2001-02-03`)).status).toBe(400);
    for (const [path, amount] of [
      [postingDay, "9007199254740993"],
      [reversalDay, "-9007199254740993"],
      [`${report}?from=2001-02-03&to=2001-02-04`, 0],
    ] as const) {
      const response = await finance.request(path);
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({
        total: amount, categories: [{ categoryId: category.id, name: label, netPosted: amount }],
      });
    }
    expect(await (await finance.request(`${report}?from=2001-02-05&to=2001-02-05`)).json())
      .toEqual({ total: 0, categories: [] });

    await prisma.rolePermission.deleteMany({ where: { roleId: editor.role.id, permission: { code: "expenses.create" } } });
    expect((await editor.request(expenses, "POST", draftInput, draftKey)).status).toBe(403);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    await prisma.$disconnect();
  }
});
