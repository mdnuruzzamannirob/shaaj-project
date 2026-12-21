import { randomBytes, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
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

test("scoped operators record online settlements and COD statement evidence once", async () => {
  const prisma = createPrismaClient(url);
  const key = randomBytes(32);
  const origin = "https://payments.example.test";
  const server = createApp(prisma, undefined, {
    origins: new Map([[origin, "STAFF"]]), key, secureCookies: false,
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1`;
  const cookies = new Map<string, string>();
  let csrf = "";
  async function request(path: string, method = "GET", body?: object, retry?: string, proof = true) {
    const headers = new Headers({ Origin: origin, Cookie: [...cookies].map(([name, value]) => `${name}=${value}`).join("; ") });
    if (proof) headers.set("X-CSRF-Token", csrf);
    if (body) headers.set("Content-Type", "application/json");
    if (retry) headers.set("Idempotency-Key", retry);
    return fetch(base + path, { method, headers, body: body && JSON.stringify(body) });
  }
  async function fixture(provider = "bkash", status = "paid", amount = 1000n, verified = true) {
    const order = await prisma.order.create({ data: { number: randomUUID(), status: "confirmed", total: amount, paymentMethod: provider } });
    return prisma.payment.create({ data: {
      orderId: order.id, provider, amount, currency: "BDT", status, reference: provider === "cod" ? order.id : randomUUID(),
      verifiedAt: verified ? new Date() : null, transactionReference: verified ? randomUUID() : null,
    } });
  }
  try {
    const grants = await Promise.all(["payments.read", "payments.reconcile"].map((code) =>
      prisma.permission.upsert({ where: { code }, update: {}, create: { code, description: code } })));
    const role = await prisma.role.create({ data: { name: randomUUID(), permissions: { create: grants.map(({ id }) => ({ permissionId: id })) } } });
    const user = await prisma.user.create({ data: { email: `${randomUUID()}@example.test`, passwordHash: "unused",
      kind: "STAFF", status: "ACTIVE", verifiedAt: new Date(), roles: { create: { roleId: role.id } } } });
    const { session } = await createSession(prisma, user.id);
    cookies.set("shaaj_staff_access", await signAccessToken(key, user.id, session.id, "STAFF", new Date(Date.now() + 600_000)));
    const csrfResponse = await request("/auth/csrf");
    expect(csrfResponse.status).toBe(200);
    csrf = (await csrfResponse.json()).csrfToken;
    for (const header of csrfResponse.headers.getSetCookie()) {
      const cookie = parseSetCookie(header);
      if (cookie?.value) cookies.set(cookie.name, cookie.value);
    }
    const preflight = await fetch(base + `/admin/payments/${randomUUID()}/settlements`, { method: "OPTIONS", headers: { Origin: origin } });
    expect(preflight.status).toBe(204);
    const payment = await fixture();
    const path = `/admin/payments/${payment.id}/settlements`;
    const input = { reference: `payout-${randomUUID()}`, gross: 1000, fee: 25, net: 975, settledAt: new Date().toISOString() };
    const retry = randomUUID();
    expect((await request(path, "POST", input, retry, false)).status).toBe(403);
    expect((await request(path, "POST", { ...input, net: 976 }, retry)).status).toBe(400);
    expect((await request(path, "POST", { ...input, gross: 999, net: 974 }, retry)).status).toBe(409);
    expect((await request(path, "POST", { ...input, settledAt: new Date(Date.now() + 60_000).toISOString() }, retry)).status).toBe(400);
    const concurrent = await Promise.all([request(path, "POST", input, retry), request(path, "POST", input, retry)]);
    expect(concurrent.map(({ status }) => status)).toEqual([200, 200]);
    const result = await concurrent[0].json();
    expect(await concurrent[1].json()).toEqual(result);
    expect(await (await request(path, "POST", input, retry)).json()).toEqual(result);
    expect((await request(path, "POST", { ...input, reference: "changed" }, retry)).status).toBe(409);
    expect((await request(path, "POST", input, randomUUID())).status).toBe(409);
    expect(await prisma.settlement.count({ where: { paymentId: payment.id } })).toBe(1);
    expect(await prisma.audit.count({ where: { actorId: user.id, action: "payment.settlement", target: `settlements/${result.id}` } })).toBe(1);
    expect(await prisma.payment.findUniqueOrThrow({ where: { id: payment.id } }))
      .toMatchObject({ status: "paid", collectedAt: new Date(input.settledAt) });
    expect(await prisma.financialEvent.findMany({ where: { eventKey: { contains: result.id } } }))
      .toMatchObject([{ eventKey: `settlement:${result.id}:fee`, kind: "settlement_fee", direction: "debit",
        amount: 25n, recognizedAt: new Date(input.settledAt) }]);
    const zeroFee = await fixture("sslcommerz");
    const freeSettlement = await request(`/admin/payments/${zeroFee.id}/settlements`, "POST", {
      ...input, fee: 0, net: 1000, settledAt: new Date(Date.parse(input.settledAt) - 1000).toISOString(),
    }, randomUUID());
    expect(freeSettlement.status).toBe(200);
    const free = await freeSettlement.json();
    expect(await prisma.financialEvent.count({ where: { eventKey: `settlement:${free.id}:fee` } })).toBe(0);
    expect(await (await request(`/admin/payments/${payment.id}`)).json()).toMatchObject({
      amount: 1000, status: "paid", collectedAt: input.settledAt,
      settlement: { id: result.id, reference: input.reference, gross: 1000, fee: 25, net: 975 },
    });
    expect(await (await request(`/admin/payments?q=${payment.reference}&status=paid&limit=1`)).json())
      .toMatchObject({ total: 1, page: 1, limit: 1, items: [{ id: payment.id }] });
    expect(await (await request(`/admin/settlements?from=${encodeURIComponent(input.settledAt)}&to=${encodeURIComponent(input.settledAt)}`)).json())
      .toMatchObject({ total: 1, items: [{ id: result.id, paymentId: payment.id, gross: 1000 }] });
    expect((await request("/admin/settlements?from=2027-01-01T00:00:00Z&to=2026-01-01T00:00:00Z")).status).toBe(400);
    expect((await request(`/admin/payments/${randomUUID()}`)).status).toBe(404);
    expect((await request(`/admin/payments/${randomUUID()}/settlements`, "POST", input, randomUUID())).status).toBe(404);
    for (const [provider, status, verified] of [["cod", "pending", false], ["bkash", "pending", false], ["sslcommerz", "review", true], ["bkash", "paid", false]] as const) {
      const blocked = await fixture(provider, status, 1000n, verified);
      expect((await request(`/admin/payments/${blocked.id}/settlements`, "POST", input, randomUUID())).status).toBe(409);
      expect((await prisma.payment.findUniqueOrThrow({ where: { id: blocked.id } })).collectedAt).toBeNull();
      if (provider === "cod") expect(await (await request(`/admin/payments/${blocked.id}`)).json())
        .toMatchObject({ provider: "cod", status: "pending", collectedAt: null, settlement: null });
    }
    // Decimal strings preserve amounts beyond JS's exact integer range.
    const large = await fixture("sslcommerz", "paid", 9007199254740993n);
    expect((await request(`/admin/payments/${large.id}/settlements`, "POST", {
      ...input, gross: "9007199254740993", fee: "1", net: "9007199254740992",
    }, randomUUID())).status).toBe(200);
    expect(await (await request(`/admin/payments/${large.id}`)).json()).toMatchObject({
      amount: "9007199254740993", settlement: { gross: "9007199254740993", fee: 1, net: "9007199254740992" },
    });

    const statements = "/admin/cod-settlements";
    const cod = await fixture("cod", "pending", 1000n, false);
    const tracking = randomUUID();
    await prisma.shipment.create({ data: { carrier: "Pathao", orderId: cod.orderId, tracking, status: "delivered" } });
    const statement = {
      carrier: "Pathao", reference: randomUUID(), statementDate: "2027-02-01",
      gross: "9007199254741993", fee: 26, net: "9007199254741967",
      lines: [
        { tracking, gross: 1000, fee: 25, net: 975 },
        { tracking: "other-" + tracking, gross: "9007199254740993", fee: 1, net: "9007199254740992" },
      ],
    };
    const statementRetry = randomUUID();
    expect((await fetch(base + statements, { method: "OPTIONS", headers: { Origin: origin } })).status).toBe(204);
    expect((await request(statements, "POST", statement, statementRetry, false)).status).toBe(403);
    expect((await request(statements, "POST", statement)).status).toBe(400);
    expect((await request(statements, "POST", { ...statement, lines: [statement.lines[0], statement.lines[0]] }, statementRetry)).status).toBe(400);
    expect((await request(statements, "POST", { ...statement, lines: [statement.lines[0]] }, statementRetry)).status).toBe(409);
    expect((await request(statements, "POST", { ...statement, net: 999 }, statementRetry)).status).toBe(409);
    expect((await request(statements, "POST", { ...statement, lines: [{ ...statement.lines[0], fee: 24 }, statement.lines[1]] }, statementRetry)).status).toBe(409);
    expect(await prisma.codBatch.count({ where: { reference: statement.reference } })).toBe(0);
    const posts = await Promise.all([
      request(statements, "POST", statement, statementRetry),
      request(statements, "POST", { ...statement, lines: [...statement.lines].reverse() }, statementRetry),
    ]);
    expect(posts.map(({ status }) => status)).toEqual([200, 200]);
    const batch = await posts[0].json();
    expect(batch).toMatchObject({ status: "pending", id: expect.any(String) });
    expect(await posts[1].json()).toEqual(batch);
    expect((await request(statements, "POST", { ...statement, reference: randomUUID() }, statementRetry)).status).toBe(409);
    expect((await request(statements, "POST", statement, randomUUID())).status).toBe(409);
    expect(await prisma.audit.count({ where: { actorId: user.id, action: "cod-statement.record", target: `cod-settlements/${batch.id}` } })).toBe(1);
    const detail = await (await request(`${statements}/${batch.id}`)).json();
    expect(detail).toMatchObject({
      gross: statement.gross, fee: 26, net: statement.net, statementDate: statement.statementDate,
      lines: expect.arrayContaining([
        expect.objectContaining({ tracking, status: "unmatched", paymentId: null, shipmentId: null }),
        expect.objectContaining({ tracking: "other-" + tracking, gross: statement.lines[1].gross, status: "unmatched" }),
      ]),
    });
    expect(detail.lines).toHaveLength(2);
    expect(await (await request(`${statements}?carrier=Pathao&status=pending&from=2027-02-01&to=2027-02-01`)).json())
      .toMatchObject({ total: 1, items: [{ id: batch.id, gross: statement.gross }] });
    expect((await request(`${statements}?from=2027-02-02&to=2027-02-01`)).status).toBe(400);
    expect((await request(`${statements}/${randomUUID()}`)).status).toBe(404);
    expect(await prisma.payment.findUniqueOrThrow({ where: { id: cod.id } })).toMatchObject({ status: "pending", collectedAt: null });
    expect(await prisma.financialEvent.count({ where: { eventKey: { contains: batch.id } } })).toBe(0);


    const statementDate = "2026-01-02";
    const deliveredAt = new Date("2026-01-02T10:00:00Z");
    const firstTracking = randomUUID();
    const secondTracking = randomUUID();
    const wrongTracking = randomUUID();
    async function deliveredCod(tracking: string, status: string, amount = 50_000n) {
      const record = await fixture("cod", "pending", amount, false);
      await prisma.order.update({ where: { id: record.orderId }, data: { status } });
      const shipment = await prisma.shipment.create({ data: {
        carrier: "Pathao", orderId: record.orderId, tracking, status,
        deliveredAt: status === "delivered" ? deliveredAt : null,
      } });
      return { record, shipment };
    }
    const first = await deliveredCod(firstTracking, "delivered");
    const second = await deliveredCod(secondTracking, "dispatched");
    const wrong = await deliveredCod(wrongTracking, "delivered", 40_000n);
    const statementLine = (tracking: string) => ({ tracking, gross: 50_000, fee: 2500, net: 47_500 });
    async function recordBatch(lines: ReturnType<typeof statementLine>[]) {
      const created = await request(statements, "POST", {
        carrier: "Pathao", reference: randomUUID(), statementDate,
        gross: 50_000 * lines.length, fee: 2500 * lines.length, net: 47_500 * lines.length, lines,
      }, randomUUID());
      expect(created.status).toBe(200);
      return (await created.json()).id as string;
    }

    const primary = await recordBatch([statementLine(firstTracking), statementLine(secondTracking)]);
    const primaryPath = `${statements}/${primary}/reconcile`;
    const invalid = await recordBatch([statementLine(wrongTracking), statementLine(randomUUID())]);
    const reconcileKey = randomUUID();
    expect((await request(primaryPath, "POST", undefined, reconcileKey, false)).status).toBe(403);
    const reconciled = await Promise.all([
      request(primaryPath, "POST", undefined, reconcileKey),
      request(primaryPath, "POST", undefined, reconcileKey),
    ]);
    expect(reconciled.map(({ status }) => status)).toEqual([200, 200]);
    const partial = { id: primary, status: "partial", matched: 1, unmatched: 1 };
    expect(await reconciled[0].json()).toEqual(partial);
    expect(await reconciled[1].json()).toEqual(partial);
    expect(await prisma.payment.findUniqueOrThrow({ where: { id: first.record.id } }))
      .toMatchObject({ status: "paid", collectedAt: deliveredAt });
    expect(await prisma.payment.findUniqueOrThrow({ where: { id: second.record.id } }))
      .toMatchObject({ status: "pending", collectedAt: null });
    expect(await (await request(`${statements}/${primary}`)).json()).toMatchObject({ lines: expect.arrayContaining([
      expect.objectContaining({ tracking: firstTracking, status: "matched", paymentId: first.record.id, shipmentId: first.shipment.id }),
      expect.objectContaining({ tracking: secondTracking, status: "unmatched", matchReason: "delivery_unverified" }),
    ]) });
    expect(await (await request(`${statements}/${invalid}/reconcile`, "POST", undefined, randomUUID())).json())
      .toEqual({ id: invalid, status: "partial", matched: 0, unmatched: 2 });
    expect(await (await request(`${statements}/${invalid}`)).json()).toMatchObject({ lines: expect.arrayContaining([
      expect.objectContaining({ tracking: wrongTracking, matchReason: "amount_mismatch" }),
      expect.objectContaining({ matchReason: "tracking_not_found" }),
    ]) });
    expect(await prisma.payment.findUniqueOrThrow({ where: { id: wrong.record.id } }))
      .toMatchObject({ status: "pending", collectedAt: null });

    await prisma.order.update({ where: { id: second.record.orderId }, data: { status: "delivered" } });
    await prisma.shipment.update({ where: { id: second.shipment.id }, data: { status: "delivered", deliveredAt } });
    expect(await (await request(primaryPath, "POST", undefined, reconcileKey)).json()).toEqual(partial);
    expect(await (await request(primaryPath, "POST", undefined, randomUUID())).json())
      .toEqual({ id: primary, status: "reconciled", matched: 2, unmatched: 0 });

    const duplicate = await recordBatch([statementLine(firstTracking)]);
    expect(await (await request(`${statements}/${duplicate}/reconcile`, "POST", undefined, randomUUID())).json())
      .toEqual({ id: duplicate, status: "partial", matched: 0, unmatched: 1 });
    expect(await (await request(`${statements}/${duplicate}`)).json())
      .toMatchObject({ lines: [{ matchReason: "payment_already_matched", paymentId: null }] });
    expect(await prisma.codBatchLine.count({ where: { paymentId: first.record.id } })).toBe(1);
    const matched = await prisma.codBatchLine.findMany({ where: { batchId: primary, status: "matched" } });
    const feeKeys = matched.map(({ id }) => `cod-batch-line:${id}:fee`);
    const matchedFees = await prisma.financialEvent.findMany({ where: { eventKey: { in: feeKeys } } });
    expect(matchedFees).toHaveLength(2);
    for (const fee of matchedFees) expect(fee).toMatchObject({
      amount: 2500n, kind: "settlement_fee", direction: "debit", recognizedAt: new Date("2026-01-01T18:00:00Z"),
    });
    const unresolved = await prisma.codBatchLine.findMany({ where: { batchId: { in: [invalid, duplicate] } } });
    expect(await prisma.financialEvent.count({ where: { eventKey: { in: unresolved.map(({ id }) => `cod-batch-line:${id}:fee`) } } })).toBe(0);

    const legacy = await fixture();
    const settledAt = new Date("2026-01-01T13:00:00Z");
    await prisma.payment.update({ where: { id: legacy.id }, data: { collectedAt: settledAt } });
    const legacyPayout = await prisma.settlement.create({ data: {
      paymentId: legacy.id, reference: randomUUID(), gross: 1000n, fee: 30n, net: 970n, settledAt,
    } });
    const backfillSql = await readFile(new URL("../../prisma/migrations/20261222034000_backfill_verified_settlement_fees/migration.sql", import.meta.url), "utf8");
    await prisma.financialEvent.delete({ where: { eventKey: feeKeys[0] } });
    expect(await prisma.$executeRawUnsafe(backfillSql)).toBe(2);
    expect(await prisma.$executeRawUnsafe(backfillSql)).toBe(0);
    expect(await prisma.financialEvent.findUniqueOrThrow({ where: { eventKey: `settlement:${legacyPayout.id}:fee` } }))
      .toMatchObject({ kind: "settlement_fee", amount: 30n, recognizedAt: settledAt });
    expect(await prisma.financialEvent.count({ where: { eventKey: { in: feeKeys } } })).toBe(2);
    const contestedTracking = randomUUID();
    const contested = await deliveredCod(contestedTracking, "delivered");
    const competingIds = await Promise.all([
      recordBatch([statementLine(contestedTracking)]), recordBatch([statementLine(contestedTracking)]),
    ]);
    const competing = await Promise.all(competingIds.map(async (id) => {
      const response = await request(`${statements}/${id}/reconcile`, "POST", undefined, randomUUID());
      expect(response.status).toBe(200);
      return response.json();
    }));
    expect(competing.map(({ matched }) => matched).sort()).toEqual([0, 1]);
    expect(await prisma.codBatchLine.count({ where: { paymentId: contested.record.id } })).toBe(1);


    await prisma.rolePermission.deleteMany({ where: { roleId: role.id, permission: { code: "payments.reconcile" } } });
    expect((await request(path, "POST", input, retry)).status).toBe(403);
    expect((await request("/admin/settlements")).status).toBe(403);
    expect((await request(statements, "POST", statement, statementRetry)).status).toBe(403);
    expect((await request(statements)).status).toBe(403);
    expect((await request(primaryPath, "POST", undefined, reconcileKey)).status).toBe(403);
    expect((await request(`${statements}/${batch.id}`)).status).toBe(403);
    expect((await request(`/admin/payments/${payment.id}`)).status).toBe(200);
    await prisma.session.update({ where: { id: session.id }, data: { revokedAt: new Date() } });
    expect((await request(`/admin/payments/${payment.id}`)).status).toBe(403);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    await prisma.$disconnect();
  }
});
