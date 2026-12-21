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
  const staffOrigin = "https://returns-staff.example.test";
  const suffix = randomUUID();
  const product = await prisma.product.create({ data: {
    slug: `return-${suffix}`, names: {}, details: {}, descriptions: {},
    variants: { create: [{ sku: `RETURN-${suffix.toUpperCase()}`, options: { size: "S" } }, { sku: `EXCLUDED-${suffix.toUpperCase()}`, options: { size: "M" } },
      { sku: `REPLACEMENT-${suffix.toUpperCase()}`, options: { size: "L" }, price: { create: { regular: 40_000n } } }] },
  }, include: { variants: true } });
  const variant = product.variants.find(({ sku }) => sku.startsWith("RETURN-"))!;
  const excluded = product.variants.find(({ sku }) => sku.startsWith("EXCLUDED-"))!;
  const replacementVariant = product.variants.find(({ sku }) => sku.startsWith("REPLACEMENT-"))!;
  const originalDays = process.env.RETURN_WINDOW_DAYS;
  const originalExclusions = process.env.RETURN_EXCLUDED_VARIANT_IDS;
  process.env.RETURN_WINDOW_DAYS = "7";
  process.env.RETURN_EXCLUDED_VARIANT_IDS = excluded.id;
  const server = createApp(prisma, undefined, { origins: new Map([[origin, "CUSTOMER"], [staffOrigin, "STAFF"]]), key, secureCookies: false }).listen(0, "127.0.0.1");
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
  async function staff(codes: string[]) {
    const permissions = await Promise.all(codes.map((code) => prisma.permission.upsert({
      where: { code }, create: { code, description: code }, update: {},
    })));
    const role = await prisma.role.create({ data: { name: randomUUID(), permissions: {
      create: permissions.map(({ id }) => ({ permissionId: id })),
    } } });
    const user = await prisma.user.create({ data: { email: `${randomUUID()}@example.test`, kind: "STAFF",
      status: "ACTIVE", passwordHash: "unused", roles: { create: { roleId: role.id } } } });
    const { session } = await createSession(prisma, user.id);
    const access = await signAccessToken(key, user.id, session.id, "STAFF", new Date(Date.now() + 600_000));
    const csrfResponse = await fetch(base + "/auth/csrf", { headers: { Origin: staffOrigin } });
    const csrf = (await csrfResponse.json()).csrfToken;
    const cookies = csrfResponse.headers.getSetCookie().map((header) => parseSetCookie(header))
      .map((cookie) => `${cookie.name}=${cookie.value}`).join("; ");
    return {
      userId: user.id, roleId: role.id,
      request(path: string, body?: object, retry = randomUUID(), proof = true) {
        const headers = new Headers({ Origin: staffOrigin, Cookie: `shaaj_staff_access=${access}; ${cookies}` });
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

    const reviewer = await staff(["returns.create", "returns.read", "returns.transition", "exchanges.read", "exchanges.transition", "shipments.transition", "refunds.read", "refunds.transition"]);
    const reader = await staff(["returns.read"]);
    const guestOrder = await prisma.order.create({ data: {
      number: randomUUID(), status: "delivered", guestHash: randomUUID(), address: { phone: "+8801700000000" },
      lines: { create: { variantId: variant.id, quantity: 2 } },
    }, include: { lines: true } });
    const guestLine = guestOrder.lines[0].id;
    const guestShipment = await prisma.shipment.create({ data: {
      orderId: guestOrder.id, carrier: "Manual", status: "delivered", deliveredAt: new Date(),
      lines: { create: { orderLineId: guestLine, quantity: 2 } },
    } });
    const admin = "/admin/returns";
    const guestInput = { lineId: guestLine, quantity: 2, reason: "Wrong size", contactEvidenceReference: "TICKET-163" };
    expect((await owner.request(create, { ...input, lineId: guestLine, quantity: 1 })).status).toBe(403);
    expect((await reader.request(admin, guestInput)).status).toBe(403);
    expect((await reviewer.request(admin, guestInput, randomUUID(), false)).status).toBe(403);
    expect((await reviewer.request(admin, { ...guestInput, contactEvidenceReference: "" })).status).toBe(400);
    expect((await reviewer.request(admin, { ...guestInput, lineId: line.id })).status).toBe(403);
    const guestKey = randomUUID();
    const created = await reviewer.request(admin, guestInput, guestKey);
    expect(created.status).toBe(200);
    const guestClaim = await created.json();
    expect(await (await reviewer.request(admin, guestInput, guestKey)).json()).toEqual(guestClaim);
    expect((await reviewer.request(admin, guestInput)).status).toBe(409);
    const listing = await (await reader.request(`${admin}?status=requested&q=${guestOrder.number}`)).json();
    expect(listing).toMatchObject({ total: 1, items: [{ id: guestClaim.id, status: "requested" }] });
    expect(JSON.stringify(listing)).not.toContain("TICKET-163");
    expect(await (await reader.request(`${admin}/${guestClaim.id}`)).json())
      .toMatchObject({ status: "requested", contactEvidenceReference: "TICKET-163" });

    const action = `${admin}/${guestClaim.id}/actions`;
    const approve = { action: "approve", reason: "Guest evidence reviewed" };
    expect((await reader.request(action, approve)).status).toBe(403);
    const approveKey = randomUUID();
    const approvals = await Promise.all([reviewer.request(action, approve, approveKey), reviewer.request(action, approve, approveKey)]);
    expect(approvals.map(({ status }) => status)).toEqual([200, 200]);
    for (const response of approvals) expect(await response.json()).toEqual({ id: guestClaim.id, status: "approved" });
    expect((await reviewer.request(action, { action: "reject", reason: "Conflicting review" })).status).toBe(409);
    expect(await prisma.audit.count({ where: { actorId: reviewer.userId, target: `returns/${guestClaim.id}` } })).toBe(2);
    const warehouse = await prisma.warehouse.create({ data: { code: randomUUID(), name: "Return desk", active: true } });
    async function originalIssue(orderLineId: string, shipmentId: string, entries: { cost: bigint; receivedAt: Date }[]) {
      const supplier = await prisma.supplier.create({ data: { name: "Original cost fixture", phone: "", email: "", active: true } });
      const sourceWarehouse = await prisma.warehouse.create({ data: { code: randomUUID(), name: "Original dispatch warehouse", active: true } });
      const sourceStock = await prisma.stock.upsert({
        where: { warehouseId_variantId: { warehouseId: sourceWarehouse.id, variantId: variant.id } }, update: {},
        create: { variantId: variant.id, warehouseId: sourceWarehouse.id, onHand: 0 },
      });
      const issues = [];
      for (const { cost, receivedAt } of entries) {
        const purchase = await prisma.purchase.create({ data: {
          supplierId: supplier.id, reference: randomUUID(), status: "confirmed",
          lineItems: { create: { variantId: variant.id, quantity: 1, cost } },
        }, include: { lineItems: true } });
        const receipt = await prisma.receipt.create({ data: {
          purchaseId: purchase.id, warehouseId: warehouse.id, staffId: reviewer.userId, reference: randomUUID(), receivedAt,
          lines: { create: { lineId: purchase.lineItems[0].id, quantity: 1, unitCost: cost } },
        }, include: { lines: true } });
        const lot = await prisma.stockLot.create({ data: {
          stockId: sourceStock.id, receiptLineId: receipt.lines[0].id, unitCost: cost, receivedAt, sellableQty: 0,
        } });
        issues.push(await prisma.costIssue.create({ data: {
          lotId: lot.id, orderLineId, shipmentId, quantity: 1, unitCost: cost, role: "sale", operationKey: randomUUID(),
        } }));
      }
      return issues;
    }
    const [olderIssue, newerIssue] = await originalIssue(guestLine, guestShipment.id, [
      { cost: 30_000n, receivedAt: new Date("2026-01-01") },
      { cost: 34_000n, receivedAt: new Date("2026-01-02") },
    ]);
    await prisma.financialEvent.create({ data: {
      kind: "cogs", direction: "debit", eventKey: `cost-issue:${olderIssue.id}:cogs`, amount: 30_000n, recognizedAt: new Date(),
    } });
    const receipt = { action: "receive", receivedQuantity: 1, reason: "Physical parcel counted" };
    const inspection = { action: "inspect", sellable: 0, damaged: 1, warehouseId: warehouse.id, reason: "Damaged garment" };
    expect((await reviewer.request(action, inspection)).status).toBe(403);
    const quality = await prisma.permission.upsert({ where: { code: "quality-control.inspect" },
      create: { code: "quality-control.inspect", description: "Inspect" }, update: {} });
    const qualityRole = await prisma.role.create({ data: { name: randomUUID(), permissions: { create: { permissionId: quality.id } } } });
    await prisma.userRole.create({ data: { userId: reviewer.userId, roleId: qualityRole.id } });
    expect((await reviewer.request(action, inspection)).status).toBe(409);
    expect((await reviewer.request(action, { ...receipt, receivedQuantity: 3 })).status).toBe(409);
    const receiptKey = randomUUID();
    expect(await (await reviewer.request(action, receipt, receiptKey)).json()).toEqual({ id: guestClaim.id, status: "received" });
    expect(await (await reviewer.request(action, receipt, receiptKey)).json()).toEqual({ id: guestClaim.id, status: "received" });
    expect((await reviewer.request(action, receipt)).status).toBe(409);
    expect((await reviewer.request(action, { ...inspection, sellable: 1 })).status).toBe(409);
    await prisma.warehouse.update({ where: { id: warehouse.id }, data: { active: false } });
    expect((await reviewer.request(action, inspection)).status).toBe(409);
    await prisma.warehouse.update({ where: { id: warehouse.id }, data: { active: true } });
    const inspectKey = randomUUID();
    const inspected = await Promise.all([reviewer.request(action, inspection, inspectKey), reviewer.request(action, inspection, inspectKey)]);
    expect(inspected.map(({ status }) => status)).toEqual([200, 200]);
    for (const response of inspected) expect(await response.json()).toEqual({ id: guestClaim.id, status: "inspected" });
    expect(await (await reader.request(`${admin}/${guestClaim.id}`)).json()).toMatchObject({
      status: "inspected", receivedQuantity: 1, sellable: 0, damaged: 1,
      inspectionWarehouseId: warehouse.id, receiptReason: receipt.reason, inspectionReason: inspection.reason,
      costLinkStatus: "linked", costLinks: [{ costIssueId: olderIssue.id, sellable: 0, damaged: 1 }],
    });
    expect((await reviewer.request(admin, { ...guestInput, quantity: 1 })).status).toBe(409);
    expect(await prisma.returnCostLink.count({ where: { costIssueId: newerIssue.id } })).toBe(0);
    const recoveredStock = await prisma.stock.findUniqueOrThrow({ where: { warehouseId_variantId: { warehouseId: warehouse.id, variantId: variant.id } } });
    expect(recoveredStock.onHand).toBe(0);
    expect(await prisma.stockLot.findFirstOrThrow({ where: { stockId: recoveredStock.id } }))
      .toMatchObject({ unitCost: 30_000n, damagedQty: 1, sellableQty: 0 });
    expect(await prisma.movement.count({ where: { reference: guestClaim.id, kind: "customer_return_damaged" } })).toBe(1);
    expect(await prisma.financialEvent.findUniqueOrThrow({ where: { eventKey: `cost-issue:${olderIssue.id}:recovery:${guestClaim.id}` } }))
      .toMatchObject({ amount: 30_000n, direction: "credit", kind: "cogs_reversal" });
    expect((await reviewer.request(action, { action: "recover-cost", reason: "Already recovered" })).status).toBe(409);
    const priorInspection = await prisma.returnClaim.create({ data: {
      lineId: guestLine, quantity: 1, receivedQuantity: 1, sellable: 1, damaged: 0, reason: "Earlier linked inspection",
      status: "inspected", inspectedAt: new Date(), inspectionWarehouseId: warehouse.id, costLinkStatus: "linked",
      costLinks: { create: { costIssueId: newerIssue.id, sellable: 1, damaged: 0 } },
    } });
    const recoverPath = `${admin}/${priorInspection.id}/actions`;
    const recoverBody = { action: "recover-cost", reason: "Restore earlier linked inspection" };
    const recoverKey = randomUUID();
    const recoveries = await Promise.all([
      reviewer.request(recoverPath, recoverBody, recoverKey), reviewer.request(recoverPath, recoverBody, recoverKey),
    ]);
    expect(recoveries.map(({ status }) => status)).toEqual([200, 200]);
    expect((await reviewer.request(recoverPath, recoverBody)).status).toBe(409);
    expect(await prisma.movement.count({ where: { reference: priorInspection.id, kind: "customer_return_sellable" } })).toBe(1);

    expect(await prisma.audit.count({ where: { target: `returns/${guestClaim.id}`, action: "return.inspect" } })).toBe(1);
    await prisma.userRole.deleteMany({ where: { userId: reviewer.userId, roleId: qualityRole.id } });
    expect((await reviewer.request(action, inspection, inspectKey)).status).toBe(403);

    const rejected = await reviewer.request(`${admin}/${active.id}/actions`, { action: "reject", reason: "Inspection request withdrawn" });
    expect(await rejected.json()).toEqual({ id: active.id, status: "rejected" });
    expect((await owner.request(eligibility)).status).toBe(200);

    const exchangeOrder = await prisma.order.create({ data: { number: randomUUID(), status: "delivered", customerId: owner.id,
      lines: { create: { variantId: variant.id, quantity: 1, unitPrice: 40_000n } } }, include: { lines: true } });
    const exchangeLine = exchangeOrder.lines[0].id;
    await prisma.shipment.create({ data: { orderId: exchangeOrder.id, carrier: "Manual", status: "delivered", deliveredAt: new Date(),
      lines: { create: { orderLineId: exchangeLine, quantity: 1 } } } });
    const exchangeInput = { lineId: exchangeLine, quantity: 1, reason: "Larger size", variantId: replacementVariant.id };
    const exchangePath = "/exchanges";
    expect((await other.request(exchangePath, exchangeInput)).status).toBe(403);
    expect((await owner.request(exchangePath, { ...exchangeInput, variantId: variant.id })).status).toBe(409);
    await prisma.price.update({ where: { variantId: replacementVariant.id }, data: { regular: 40_001n } });
    expect((await owner.request(exchangePath, exchangeInput)).status).toBe(409);
    await prisma.price.update({ where: { variantId: replacementVariant.id }, data: { regular: 40_000n } });
    const exchangeKey = randomUUID();
    const exchangeResponse = await owner.request(exchangePath, exchangeInput, exchangeKey);
    expect(exchangeResponse.status).toBe(200);
    const openedExchange = await exchangeResponse.json();
    expect(await (await owner.request(exchangePath, exchangeInput, exchangeKey)).json()).toEqual(openedExchange);
    expect((await owner.request(create, { lineId: exchangeLine, quantity: 1, reason: "Duplicate claim" })).status).toBe(409);
    const exchange = await prisma.exchange.findUniqueOrThrow({ where: { id: openedExchange.id } });
    const exchangeAction = `/admin/exchanges/${exchange.id}/actions`;
    const stock = await prisma.stock.create({ data: { warehouseId: warehouse.id, variantId: replacementVariant.id, onHand: 1 } });
    const reserve = { action: "reserve", warehouseId: warehouse.id, reason: "Fit replacement" };
    expect((await reviewer.request(exchangeAction, reserve)).status).toBe(409);
    const claimAction = `${admin}/${exchange.returnId}/actions`;
    expect((await reviewer.request(claimAction, approve)).status).toBe(200);
    expect((await reviewer.request(claimAction, receipt)).status).toBe(200);
    await prisma.userRole.create({ data: { userId: reviewer.userId, roleId: qualityRole.id } });
    expect((await reviewer.request(claimAction, inspection)).status).toBe(200);
    expect(await (await reader.request(`${admin}/${exchange.returnId}`)).json())
      .toMatchObject({ costLinkStatus: "unavailable", costLinks: [] });
    await prisma.price.update({ where: { variantId: replacementVariant.id }, data: { regular: 39_999n } });
    expect((await reviewer.request(exchangeAction, reserve)).status).toBe(409);
    await prisma.price.update({ where: { variantId: replacementVariant.id }, data: { regular: 40_000n } });
    expect((await reader.request(exchangeAction, reserve)).status).toBe(403);
    const reserveKey = randomUUID();
    const reserves = await Promise.all([reviewer.request(exchangeAction, reserve, reserveKey), reviewer.request(exchangeAction, reserve, reserveKey)]);
    expect(reserves.map(({ status }) => status)).toEqual([200, 200]);
    expect(await (await reviewer.request(`/admin/exchanges/${exchange.id}`)).json())
      .toMatchObject({ status: "reserved", reservation: { quantity: 1, status: "active" } });
    expect(await prisma.stock.findUniqueOrThrow({ where: { id: stock.id } })).toMatchObject({ onHand: 1, reserved: 1 });
    expect(await prisma.reservation.count({ where: { exchangeId: exchange.id } })).toBe(1);
    expect((await reviewer.request(exchangeAction, reserve)).status).toBe(409);
    const rejectKey = randomUUID();
    const rejectExchange = { action: "reject", reason: "Buyer declined replacement" };
    expect(await (await reviewer.request(exchangeAction, rejectExchange, rejectKey)).json()).toMatchObject({ status: "rejected" });
    expect(await (await reviewer.request(exchangeAction, rejectExchange, rejectKey)).json()).toMatchObject({ status: "rejected" });
    expect(await prisma.stock.findUniqueOrThrow({ where: { id: stock.id } })).toMatchObject({ onHand: 1, reserved: 0 });
    expect(await prisma.reservation.findUniqueOrThrow({ where: { exchangeId: exchange.id } })).toMatchObject({ status: "released" });

    const dispatchOrder = await prisma.order.create({ data: { number: randomUUID(), status: "delivered", customerId: owner.id,
      lines: { create: { variantId: variant.id, quantity: 1, unitPrice: 40_000n } } }, include: { lines: true } });
    const dispatchLine = dispatchOrder.lines[0].id;
    const originalDispatch = await prisma.shipment.create({ data: { orderId: dispatchOrder.id, carrier: "Manual", status: "delivered", deliveredAt: new Date(),
      lines: { create: { orderLineId: dispatchLine, quantity: 1 } } } });
    const [originalCostIssue] = await originalIssue(dispatchLine, originalDispatch.id, [
      { cost: 32_000n, receivedAt: new Date("2026-01-01") },
    ]);
    const toDispatch = await (await owner.request(exchangePath, { ...exchangeInput, lineId: dispatchLine })).json();
    const dispatchExchange = await prisma.exchange.findUniqueOrThrow({ where: { id: toDispatch.id } });
    const dispatchClaim = `${admin}/${dispatchExchange.returnId}/actions`;
    expect((await reviewer.request(dispatchClaim, approve)).status).toBe(200);
    expect((await reviewer.request(dispatchClaim, receipt)).status).toBe(200);
    expect((await reviewer.request(dispatchClaim, { ...inspection, sellable: 1, damaged: 0 })).status).toBe(200);
    expect(await prisma.stock.findUniqueOrThrow({ where: { id: recoveredStock.id } })).toMatchObject({ onHand: 2 });
    expect(await prisma.financialEvent.count({ where: { eventKey: { startsWith: `cost-issue:${originalCostIssue.id}:recovery:` } } })).toBe(0);
    const dispatchAction = `/admin/exchanges/${dispatchExchange.id}/actions`;
    expect((await reviewer.request(dispatchAction, reserve)).status).toBe(200);
    const handover = { action: "dispatch", tracking: `REPLACEMENT-${suffix}`, reason: "Carrier scanned", evidenceReference: "handover-5" };
    const handoverKey = randomUUID();
    expect((await reader.request(dispatchAction, handover)).status).toBe(403);
    expect((await reviewer.request(dispatchAction, handover, handoverKey)).status).toBe(409);
    expect(await prisma.shipment.count({ where: { tracking: handover.tracking } })).toBe(0);
    expect(await prisma.stock.findUniqueOrThrow({ where: { id: stock.id } })).toMatchObject({ onHand: 1, reserved: 1 });
    const supplier = await prisma.supplier.create({ data: { name: "Receipt supplier", phone: "", email: "", active: true } });
    const purchase = await prisma.purchase.create({ data: { supplierId: supplier.id, reference: randomUUID(), status: "confirmed",
      lineItems: { create: { variantId: replacementVariant.id, quantity: 1, cost: 26_000n } } }, include: { lineItems: true } });
    const incoming = await prisma.receipt.create({ data: { purchaseId: purchase.id, warehouseId: warehouse.id, staffId: reviewer.userId,
      reference: randomUUID(), receivedAt: new Date(), lines: { create: { lineId: purchase.lineItems[0].id, quantity: 1, unitCost: 26_000n } } },
      include: { lines: true } });
    const lot = await prisma.stockLot.create({ data: {
      stockId: stock.id, receiptLineId: incoming.lines[0].id, unitCost: 26_000n, receivedAt: incoming.receivedAt, sellableQty: 1,
    } });
    const dispatched = await Promise.all([
      reviewer.request(dispatchAction, handover, handoverKey), reviewer.request(dispatchAction, handover, handoverKey),
    ]);
    expect(dispatched.map(({ status }) => status)).toEqual([200, 200]);
    const handoverResult = await dispatched[0].json();
    expect(await dispatched[1].json()).toEqual(handoverResult);
    expect(handoverResult).toMatchObject({ id: dispatchExchange.id, status: "dispatched", shipment: { tracking: handover.tracking } });
    expect(await (await reviewer.request(`/admin/exchanges/${dispatchExchange.id}`)).json()).toMatchObject({
      shipment: { id: handoverResult.shipmentId },
      claim: { costLinkStatus: "linked", costLinks: [{ costIssueId: originalCostIssue.id, sellable: 1, damaged: 0 }] },
    });
    expect((await reviewer.request(dispatchAction, { ...handover, tracking: "changed" }, handoverKey)).status).toBe(409);
    expect((await reviewer.request(dispatchAction, rejectExchange)).status).toBe(409);
    expect(await prisma.stock.findUniqueOrThrow({ where: { id: stock.id } })).toMatchObject({ onHand: 0, reserved: 0 });
    expect(await prisma.stockLot.findUniqueOrThrow({ where: { id: lot.id } })).toMatchObject({ sellableQty: 0 });
    expect(await prisma.reservation.findUniqueOrThrow({ where: { exchangeId: dispatchExchange.id } })).toMatchObject({ status: "consumed" });
    expect(await prisma.costIssue.findMany({ where: { shipmentId: handoverResult.shipmentId } })).toMatchObject([
      { lotId: lot.id, quantity: 1, unitCost: 26_000n, role: "replacement" },
    ]);
    expect(await prisma.order.findUniqueOrThrow({ where: { id: dispatchOrder.id } })).toMatchObject({ status: "delivered" });
    expect(await prisma.financialEvent.count({ where: { eventKey: { contains: dispatchOrder.id } } })).toBe(0);
    const shopperTracking = await (await owner.request("/me/exchanges")).json();
    expect(shopperTracking.items).toContainEqual({ id: dispatchExchange.id, status: "dispatched",
      shipment: { tracking: handover.tracking, status: "dispatched" } });
    expect(await (await other.request("/me/exchanges")).json()).toMatchObject({ total: 0, items: [] });

    const deliveryInput = { action: "deliver", reason: "Replacement accepted by buyer",
      evidenceReference: "replacement-POD", deliveredAt: new Date().toISOString() };
    const replacementDelivery = await reviewer.request(`/admin/shipments/${handoverResult.shipmentId}/actions`, deliveryInput);
    expect(replacementDelivery.status).toBe(200);
    expect(await replacementDelivery.json()).toMatchObject({ status: "delivered", orderStatus: "delivered" });
    const replacementIssue = await prisma.costIssue.findFirstOrThrow({ where: { shipmentId: handoverResult.shipmentId } });
    expect(await prisma.financialEvent.findUniqueOrThrow({ where: { eventKey: `cost-issue:${replacementIssue.id}:cogs` } }))
      .toMatchObject({ amount: 26_000n, kind: "cogs" });
    expect(await prisma.financialEvent.count({ where: { kind: "revenue", OR: [
      { eventKey: { contains: dispatchOrder.id } }, { eventKey: { contains: handoverResult.shipmentId } },
    ] } })).toBe(0);
    expect((await (await owner.request("/me/exchanges")).json()).items).toContainEqual({
      id: dispatchExchange.id, status: "completed", shipment: { tracking: handover.tracking, status: "delivered" },
    });

    const refundOrder = await prisma.order.create({ data: {
      number: randomUUID(), status: "delivered", customerId: owner.id, paymentMethod: "bkash", shipping: 5_000n, total: 42_000n,
      lines: { create: { variantId: variant.id, quantity: 2, unitPrice: 20_000n, discount: 5_000n, tax: 2_000n } },
    }, include: { lines: true } });
    const paymentRef = `CAPTURE-${suffix}`;
    const paid = await prisma.payment.create({ data: { orderId: refundOrder.id, provider: "bkash", amount: 42_000n,
      currency: "BDT", status: "paid", verifiedAt: new Date(), transactionReference: paymentRef } });
    const refundLine = refundOrder.lines[0].id;
    const refundParcel = await prisma.shipment.create({ data: { orderId: refundOrder.id, carrier: "Manual", status: "delivered",
      deliveredAt: new Date(), lines: { create: { orderLineId: refundLine, quantity: 2 } } } });
    await prisma.financialEvent.createMany({ data: [
      { kind: "revenue", direction: "credit", eventKey: `shipment:${refundParcel.id}:line:${refundLine}:revenue`, amount: 30_000n, recognizedAt: new Date() },
      { kind: "revenue", direction: "credit", eventKey: `order:${refundOrder.id}:shipping:revenue`, amount: 3000n, recognizedAt: new Date() },
    ] });
    async function inspectedClaim() {
      return prisma.returnClaim.create({ data: { lineId: refundLine, quantity: 1, receivedQuantity: 1, sellable: 1, damaged: 0,
        receivedAt: new Date(), inspectedAt: new Date(), inspectionWarehouseId: warehouse.id, reason: "Return verified", status: "inspected",
        allocations: { create: { shipmentId: refundParcel.id, quantity: 1 } } } });
    }
    const [returnOne, returnTwo] = [await inspectedClaim(), await inspectedClaim()];
    const refundPath = "/refunds";
    const refundInput = { returnId: returnOne.id, reason: "Refund the returned item" };
    expect((await other.request(refundPath, refundInput)).status).toBe(403);
    expect((await owner.request(refundPath, { returnId: dispatchExchange.returnId, reason: "Already exchanged" })).status).toBe(409);
    const refundKey = randomUUID();
    const firstRefund = await (await owner.request(refundPath, refundInput, refundKey)).json();
    expect(await (await owner.request(refundPath, refundInput, refundKey)).json()).toEqual(firstRefund);
    expect((await owner.request(refundPath, refundInput)).status).toBe(409);
    const secondRefund = await (await owner.request(refundPath, { ...refundInput, returnId: returnTwo.id })).json();
    const firstRefundAction = `/admin/refunds/${firstRefund.id}/actions`;
    const secondRefundAction = `/admin/refunds/${secondRefund.id}/actions`;
    const credits = { merchandiseCredit: 17_500, taxCredit: 1_000, shippingCredit: 5_000 };
    const approveRefund = { action: "approve", reason: "Reconciled approved amount", ...credits };
    expect((await reader.request(firstRefundAction, approveRefund)).status).toBe(403);
    expect((await reviewer.request(firstRefundAction, { ...approveRefund, merchandiseCredit: 17_501 })).status).toBe(409);
    expect((await reviewer.request(firstRefundAction, { ...approveRefund, taxCredit: 1_001 })).status).toBe(409);
    expect((await reviewer.request(firstRefundAction, approveRefund)).status).toBe(200);
    expect((await reviewer.request(secondRefundAction, approveRefund)).status).toBe(409);
    const secondCredits = { ...credits, shippingCredit: 0 };
    expect((await reviewer.request(secondRefundAction, { ...approveRefund, ...secondCredits })).status).toBe(200);
    for (const action of [firstRefundAction, secondRefundAction]) {
      expect((await reviewer.request(action, { action: "process", reason: "Released for external processing" })).status).toBe(200);
    }
    const verified = { action: "verify", reason: "Matched on merchant dashboard", reference: `REFUND-${suffix}`,
      sourceReference: paymentRef, ...credits };
    expect((await reviewer.request(firstRefundAction, { ...verified, sourceReference: "unrelated capture" })).status).toBe(400);
    expect((await reviewer.request(firstRefundAction, { ...verified, sourceReference: "wrong-capture" })).status).toBe(409);
    expect((await reviewer.request(firstRefundAction, { ...verified, shippingCredit: 0 })).status).toBe(409);
    const verifyKey = randomUUID();
    const verifiedPair = await Promise.all([
      reviewer.request(firstRefundAction, verified, verifyKey), reviewer.request(firstRefundAction, verified, verifyKey),
    ]);
    expect(verifiedPair.map(({ status }) => status)).toEqual([200, 200]);
    expect(await prisma.payment.findUniqueOrThrow({ where: { id: paid.id } })).toMatchObject({ status: "partially_refunded" });
    expect((await reviewer.request(secondRefundAction, { ...verified, ...secondCredits })).status).toBe(409);
    expect(await prisma.refund.findUniqueOrThrow({ where: { id: secondRefund.id } })).toMatchObject({ status: "processing", reference: null });
    expect((await reviewer.request(secondRefundAction, { ...verified, ...secondCredits, reference: `OTHER-${suffix}` })).status).toBe(200);
    expect(await prisma.payment.findUniqueOrThrow({ where: { id: paid.id } })).toMatchObject({ status: "refunded" });
    const creditEvents = await prisma.financialEvent.findMany({
      where: { OR: [{ eventKey: { endsWith: firstRefund.id } }, { eventKey: { endsWith: secondRefund.id } }] },
    });
    expect(creditEvents.map(({ amount }) => Number(amount)).sort((a, b) => a - b)).toEqual([3000, 12_500, 17_500]);
    expect(creditEvents.every(({ kind, direction }) => kind === "refund_credit" && direction === "debit")).toBe(true);
    expect(await prisma.movement.count({ where: { reference: { in: [returnOne.id, returnTwo.id] } } })).toBe(0);

    const refundHistory = await (await owner.request("/me/refunds")).json();
    expect(refundHistory).toMatchObject({ total: 2 });
    expect(refundHistory.items).toContainEqual({ id: firstRefund.id, amount: 23_500, status: "refunded" });
    expect(JSON.stringify(refundHistory)).not.toContain(paymentRef);
    expect(await (await other.request("/me/refunds")).json()).toMatchObject({ total: 0 });
    expect(await prisma.audit.count({ where: { action: "refund.verify", target: `refunds/${firstRefund.id}` } })).toBe(1);
    expect(await prisma.notification.findMany({ where: { eventKey: { endsWith: `refund.verified:${firstRefund.id}` } },
      select: { channel: true }, orderBy: { channel: "asc" } })).toEqual([{ channel: "email" }, { channel: "in_app" }]);
    expect(await prisma.notification.count({ where: { eventKey: { endsWith: `exchange.reserved:${exchange.id}` }, channel: "in_app" } })).toBe(1);
    expect(await prisma.notification.count({ where: { eventKey: { endsWith: `return.inspected:${exchange.returnId}` }, channel: "in_app" } })).toBe(1);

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
