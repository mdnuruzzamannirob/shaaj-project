import { inventoryValuation } from "../../src/modules/finance/services/inventory-valuation.service.ts";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { parseSetCookie } from "cookie";
import { expect, test } from "vitest";
import { createApp } from "../../src/app.ts";
import { createPrismaClient } from "../../src/infrastructure/database/prisma.service.ts";
import { createSession } from "../../src/modules/auth/services/session.service.ts";
import { reserveOrderStock } from "../../src/modules/inventory/services/stock-reservation.service.ts";
import { signAccessToken } from "../../src/modules/auth/services/token.service.ts";

const url = process.env.TEST_DATABASE_URL;
if (!url || new URL(url).pathname !== "/shaaj_test") throw new Error("Use the isolated shaaj_test database");

test("handover, verified delivery and RTO preserve and post original FIFO costs once", async () => {
  const prisma = createPrismaClient(url);
  const key = randomBytes(32);
  const origin = "https://fulfillment.example.test";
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
  try {
    const grants = await Promise.all(["shipments.read", "shipments.create", "shipments.transition", "orders.transition", "quality-control.inspect", "finance.read"].map((code) =>
      prisma.permission.upsert({ where: { code }, update: {}, create: { code, description: code } })));
    const role = await prisma.role.create({ data: { name: randomUUID(), permissions: { create: grants.map(({ id }) => ({ permissionId: id })) } } });
    const user = await prisma.user.create({ data: { email: `${randomUUID()}@example.test`, passwordHash: "unused", kind: "STAFF", status: "ACTIVE",
      roles: { create: { roleId: role.id } } } });
    const { session } = await createSession(prisma, user.id);
    cookies.set("shaaj_staff_access", await signAccessToken(key, user.id, session.id, "STAFF", new Date(Date.now() + 600_000)));
    const csrfResponse = await request("/auth/csrf");
    csrf = (await csrfResponse.json()).csrfToken;
    for (const header of csrfResponse.headers.getSetCookie()) {
      const cookie = parseSetCookie(header);
      if (cookie?.value) cookies.set(cookie.name, cookie.value);
    }
    const suffix = randomUUID();
    const product = await prisma.product.create({ data: { slug: `handover-${suffix}`, names: {}, details: {}, descriptions: {},
      variants: { create: { sku: `HANDOVER-${suffix.toUpperCase()}`, options: {}, price: { create: { regular: 50_000n } } } } }, include: { variants: true } });
    const variantId = product.variants[0].id;
    const firstWarehouse = await prisma.warehouse.create({ data: { code: `A-${suffix}`, name: "First", active: true } });
    const secondWarehouse = await prisma.warehouse.create({ data: { code: `B-${suffix}`, name: "Second", active: true } });
    const firstStock = await prisma.stock.create({ data: { warehouseId: firstWarehouse.id, variantId, onHand: 3 } });
    const secondStock = await prisma.stock.create({ data: { warehouseId: secondWarehouse.id, variantId, onHand: 1 } });
    const supplier = await prisma.supplier.create({ data: { name: "Fixture", phone: "", email: "", active: true } });
    // Synthetic accepted receipt lots preserve original acquisition cost and FIFO dates.
    for (const [stock, quantity, unitCost, age] of [[firstStock, 2, 30_000n, 3], [firstStock, 1, 35_000n, 2], [secondStock, 1, 40_000n, 1]] as const) {
      const purchase = await prisma.purchase.create({ data: { supplierId: supplier.id, reference: randomUUID(), status: "confirmed",
        lineItems: { create: { variantId, quantity, cost: unitCost } } }, include: { lineItems: true } });
      const receivedAt = new Date(Date.now() - age * 86_400_000);
      const receipt = await prisma.receipt.create({ data: { purchaseId: purchase.id, warehouseId: stock.warehouseId, staffId: user.id,
        reference: randomUUID(), receivedAt, lines: { create: { lineId: purchase.lineItems[0].id, quantity, unitCost } } }, include: { lines: true } });
      await prisma.stockLot.create({ data: { stockId: stock.id, receiptLineId: receipt.lines[0].id, unitCost, receivedAt, sellableQty: quantity } });
    }
    const buyer = await prisma.user.create({ data: { email: `${randomUUID()}@example.test`, kind: "CUSTOMER", status: "ACTIVE",
      verifiedAt: new Date(), passwordHash: "unused", customer: { create: { name: "Handover buyer", phone: "+8801700000000",
        locale: "en", preferences: { emailEnabled: false } } } }, include: { customer: true } });
    const order = await prisma.order.create({ data: { number: randomUUID(), status: "pending", riskStatus: "flagged", paymentMethod: "cod", shipping: 0n, total: 200_000n, customerId: buyer.customer!.id,
      lines: { create: { variantId, quantity: 4, unitPrice: 50_000n, discount: 1n } } }, include: { lines: true } });
    const lineId = order.lines[0].id;
    await prisma.$transaction((tx) => reserveOrderStock(tx, order.id, [firstWarehouse.id, secondWarehouse.id], null));
    await prisma.order.update({ where: { id: order.id }, data: { status: "confirmed" } });
    await prisma.payment.create({ data: { orderId: order.id, provider: "cod", reference: order.id, amount: 200_000n, currency: "BDT", status: "pending" } });
    const firstInput = { orderId: order.id, warehouseId: firstWarehouse.id, carrier: "Manual", tracking: `MANUAL-A-${suffix}`, lines: [{ orderLineId: lineId, quantity: 3 }] };
    const create = "/admin/shipments";
    expect((await request(create, "POST", firstInput, randomUUID())).status).toBe(409);
    await prisma.order.update({ where: { id: order.id }, data: { riskStatus: "approved" } });
    expect((await request(create, "POST", firstInput, randomUUID())).status).toBe(409);
    expect((await request(`/admin/orders/${order.id}/actions`, "POST", { action: "pack", reason: "Ready" }, randomUUID())).status).toBe(200);
    const legacy = await prisma.shipment.create({ data: { orderId: order.id, carrier: "Manual", status: "packed" } });
    expect((await request(create, "POST", firstInput, randomUUID())).status).toBe(409);
    expect((await request(`/admin/shipments/${legacy.id}/actions`, "POST", { action: "dispatch", reason: "Legacy", evidenceReference: "legacy-proof" }, randomUUID())).status).toBe(409);
    expect((await request(`/admin/shipments/${legacy.id}/actions`, "POST", { action: "cancel", reason: "Re-prepare unallocated legacy parcel" }, randomUUID())).status).toBe(200);
    expect((await request(create, "POST", { ...firstInput, carrier: "Pathao" }, randomUUID())).status).toBe(400);
    expect((await request(create, "POST", { ...firstInput, lines: [{ orderLineId: randomUUID(), quantity: 1 }] }, randomUUID())).status).toBe(409);
    expect((await request(create, "POST", { ...firstInput, lines: [{ orderLineId: lineId, quantity: 4 }] }, randomUUID())).status).toBe(409);
    const createKey = randomUUID();
    const creations = await Promise.all([request(create, "POST", firstInput, createKey), request(create, "POST", firstInput, createKey)]);
    expect(creations.map(({ status }) => status)).toEqual([200, 200]);
    const first = await creations[0].json();
    expect(await creations[1].json()).toEqual(first);
    expect((await request(create, "POST", { ...firstInput, tracking: "another", lines: [{ orderLineId: lineId, quantity: 1 }] }, randomUUID())).status).toBe(409);
    const secondInput = { ...firstInput, warehouseId: secondWarehouse.id, tracking: `MANUAL-B-${suffix}`, lines: [{ orderLineId: lineId, quantity: 1 }] };
    const second = await (await request(create, "POST", secondInput, randomUUID())).json();
    const cancelKey = randomUUID();
    const cancelPath = `/admin/shipments/${second.id}/actions`;
    const cancellations = await Promise.all([request(cancelPath, "POST", { action: "cancel", reason: "Repack" }, cancelKey), request(cancelPath, "POST", { action: "cancel", reason: "Repack" }, cancelKey)]);
    expect(cancellations.map(({ status }) => status)).toEqual([200, 200]);
    expect(await prisma.costIssue.count({ where: { orderLineId: lineId } })).toBe(0);
    expect((await prisma.stock.findUniqueOrThrow({ where: { id: secondStock.id } })).reserved).toBe(1);
    const replacement = await (await request(create, "POST", { ...secondInput, tracking: `MANUAL-B2-${suffix}` }, randomUUID())).json();
    const action = `/admin/shipments/${first.id}/actions`;
    const input = { action: "dispatch", reason: "Physical handover", evidenceReference: `HANDOVER-${suffix}` };
    const dispatchKey = randomUUID();
    expect((await request(action, "POST", input, dispatchKey, false)).status).toBe(403);
    expect((await request(action, "POST", { action: "dispatch", reason: "Missing evidence" }, dispatchKey)).status).toBe(400);
    await prisma.order.update({ where: { id: order.id }, data: { riskStatus: "flagged" } });
    expect((await request(action, "POST", input, dispatchKey)).status).toBe(409);
    expect(await prisma.costIssue.count({ where: { orderLineId: lineId } })).toBe(0);
    await prisma.order.update({ where: { id: order.id }, data: { riskStatus: "approved" } });
    await prisma.warehouse.update({ where: { id: firstWarehouse.id }, data: { active: false } });
    expect((await request(action, "POST", input, dispatchKey)).status).toBe(409);
    expect(await prisma.costIssue.count({ where: { shipmentId: first.id } })).toBe(0);
    expect((await prisma.stock.findUniqueOrThrow({ where: { id: firstStock.id } })).reserved).toBe(3);
    await prisma.warehouse.update({ where: { id: firstWarehouse.id }, data: { active: true } });
    await prisma.price.update({ where: { variantId }, data: { regular: 99_000n } });
    const handovers = await Promise.all([request(action, "POST", input, dispatchKey), request(action, "POST", input, dispatchKey)]);
    expect(handovers.map(({ status }) => status)).toEqual([200, 200]);
    expect(await handovers[0].json()).toEqual({ id: first.id, status: "dispatched", orderStatus: "packed" });
    expect(await handovers[1].json()).toEqual({ id: first.id, status: "dispatched", orderStatus: "packed" });
    expect(await prisma.notification.count({ where: { userId: buyer.id, eventKey: { endsWith: `shipment.dispatched:${first.id}` },
      channel: "in_app", status: "available" } })).toBe(1);
    const issued = await prisma.costIssue.findMany({ where: { shipmentId: first.id } });
    expect(issued.map((issue) => issue.quantity * Number(issue.unitCost)).reduce((sum, amount) => sum + amount, 0)).toBe(95_000);
    expect(issued).toHaveLength(2);
    expect(await prisma.movement.count({ where: { reference: first.id, kind: "shipment_handover" } })).toBe(2);
    expect(await prisma.stock.findUniqueOrThrow({ where: { id: firstStock.id } })).toMatchObject({ onHand: 0, reserved: 0 });
    expect(await prisma.stock.findUniqueOrThrow({ where: { id: secondStock.id } })).toMatchObject({ onHand: 1, reserved: 1 });
    expect((await request(action, "POST", { ...input, evidenceReference: "changed" }, dispatchKey)).status).toBe(409);
    expect((await request(action, "POST", input, randomUUID())).status).toBe(409);
    expect((await request(action, "POST", { action: "cancel", reason: "Too late" }, randomUUID())).status).toBe(409);
    const final = await request(`/admin/shipments/${replacement.id}/actions`, "POST", input, randomUUID());
    expect(await final.json()).toEqual({ id: replacement.id, status: "dispatched", orderStatus: "dispatched" });
    expect((await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe("dispatched");
    expect(await prisma.reservation.count({ where: { lineId, status: "active" } })).toBe(0);
    expect(await prisma.costIssue.count({ where: { orderLineId: lineId } })).toBe(3);
    expect(await prisma.financialEvent.count({ where: { kind: { in: ["revenue", "cogs"] }, eventKey: { contains: order.id } } })).toBe(0);
    const read = await (await request(`/admin/shipments/${first.id}`)).json();
    expect(read).toMatchObject({ status: "dispatched", warehouseId: firstWarehouse.id, lines: [{ orderLineId: lineId, quantity: 3 }] });
    expect(JSON.stringify(read)).not.toContain("unitCost");
    expect(await (await request(`/admin/shipments?q=${encodeURIComponent(firstInput.tracking)}`)).json()).toMatchObject({ total: 1 });
    expect(await prisma.audit.count({ where: { actorId: user.id, action: "shipment.dispatch", target: `shipments/${first.id}` } })).toBe(1);
    const rtoStart = { action: "start-rto", reason: "Verified failed delivery", evidenceReference: "carrier-return" };
    const rtoKey = randomUUID();
    expect((await request(action, "POST", rtoStart, rtoKey)).status).toBe(200);
    expect((await request(action, "POST", rtoStart, rtoKey)).status).toBe(200);
    expect((await request(action, "POST", rtoStart, randomUUID())).status).toBe(409);
    expect((await prisma.stock.findUniqueOrThrow({ where: { id: firstStock.id } })).onHand).toBe(0);
    expect((await inventoryValuation(prisma)).warehouses.find(({ warehouseId }) => warehouseId === firstWarehouse.id))
      .toMatchObject({ sellable: 0, damaged: 0, inTransit: 95_000 });
    const inspection = await (await request(`/admin/shipments/${first.id}/return-inspection`)).json();
    expect(inspection.issues).toHaveLength(2);
    expect(JSON.stringify(inspection)).not.toContain("unitCost");
    const inspect = {
      action: "inspect-rto", reason: "Opened and counted at original warehouse", evidenceReference: "inspection-1",
      issues: inspection.issues.map(({ costIssueId, quantity }: { costIssueId: string; quantity: number }) => ({
        costIssueId, sellable: quantity - 1, damaged: 1,
      })),
    };
    expect((await request(action, "POST", { ...inspect, issues: inspect.issues.slice(1) }, randomUUID())).status).toBe(409);
    expect((await prisma.stock.findUniqueOrThrow({ where: { id: firstStock.id } })).onHand).toBe(0);
    const delivery = { action: "deliver", reason: "Proof of delivery checked", evidenceReference: "POD-2", deliveredAt: new Date().toISOString() };
    const deliveryPath = `/admin/shipments/${replacement.id}/actions`;
    const deliveryKey = randomUUID();
    expect((await request(deliveryPath, "POST", delivery, deliveryKey, false)).status).toBe(403);
    expect((await request(deliveryPath, "POST", { ...delivery, deliveredAt: "2000-01-01T00:00:00Z" }, deliveryKey)).status).toBe(409);
    const reportDay = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Dhaka", year: "numeric", month: "2-digit", day: "2-digit",
    }).format(new Date(delivery.deliveredAt));
    const reportQuery = `from=${reportDay}&to=${reportDay}`;
    const profitPath = `/admin/finance/profit-loss?${reportQuery}`;
    const beforeProfit = await (await request(profitPath)).json();
    const deliveries = await Promise.all([request(deliveryPath, "POST", delivery, deliveryKey), request(deliveryPath, "POST", delivery, deliveryKey)]);
    expect(deliveries.map(({ status }) => status)).toEqual([200, 200]);
    const delivered = await deliveries[0].json();
    expect(delivered).toEqual({ id: replacement.id, status: "delivered", orderStatus: "dispatched", deliveredAt: delivery.deliveredAt });
    expect(await deliveries[1].json()).toEqual(delivered);
    expect((await request(deliveryPath, "POST", { ...delivery, evidenceReference: "changed" }, deliveryKey)).status).toBe(409);
    expect((await request(deliveryPath, "POST", delivery, randomUUID())).status).toBe(409);
    expect(await prisma.shipment.findUniqueOrThrow({ where: { id: replacement.id } })).toMatchObject({ deliveryReference: "POD-2" });
    const deliveryIssue = await prisma.costIssue.findFirstOrThrow({ where: { shipmentId: replacement.id } });
    expect(await prisma.financialEvent.findMany({
      where: { eventKey: { in: [`cost-issue:${deliveryIssue.id}:cogs`, `shipment:${replacement.id}:line:${lineId}:revenue`] } },
      orderBy: { kind: "asc" },
    })).toMatchObject([
      { kind: "cogs", amount: 40_000n, direction: "debit", recognizedAt: new Date(delivery.deliveredAt) },
      { kind: "revenue", amount: 49_999n, direction: "credit", recognizedAt: new Date(delivery.deliveredAt) },
    ]);
    const profit = await request(profitPath);
    expect(profit.status).toBe(200);
    const afterProfit = await profit.json();
    expect(BigInt(afterProfit.netRevenue) - BigInt(beforeProfit.netRevenue)).toBe(49_999n);
    expect(BigInt(afterProfit.cogs) - BigInt(beforeProfit.cogs)).toBe(40_000n);
    expect(BigInt(afterProfit.operatingProfit) - BigInt(beforeProfit.operatingProfit)).toBe(9_999n);
    const cogs = await request(`/admin/finance/cogs?${reportQuery}`);
    expect(cogs.status).toBe(200);
    expect((await cogs.json()).cogs).toEqual(afterProfit.cogs);
    const postings = await request(`/admin/finance/postings?${reportQuery}&limit=100`);
    expect(postings.status).toBe(200);
    expect((await postings.json()).items).toContainEqual(expect.objectContaining({
      eventKey: `cost-issue:${deliveryIssue.id}:cogs`, amount: 40_000,
    }));
    expect((await request("/admin/finance/profit-loss?from=invalid")).status).toBe(400);
    expect((await inventoryValuation(prisma)).warehouses.find(({ warehouseId }) => warehouseId === secondWarehouse.id))
      .toMatchObject({ inTransit: 0 });
    expect(await prisma.audit.count({ where: { action: "shipment.deliver", target: `shipments/${replacement.id}` } })).toBe(1);
    expect((await request(action, "POST", delivery, randomUUID())).status).toBe(409);
    const inspectionKey = randomUUID();
    const inspected = await Promise.all([
      request(action, "POST", inspect, inspectionKey),
      request(action, "POST", { ...inspect, issues: [...inspect.issues].reverse() }, inspectionKey),
    ]);
    expect(inspected.map(({ status }) => status)).toEqual([200, 200]);
    for (const response of inspected) expect(await response.json()).toEqual({
      id: first.id, status: "returned", orderStatus: "partially_returned",
    });
    expect((await request(action, "POST", inspect, randomUUID())).status).toBe(409);
    expect(await prisma.stock.findUniqueOrThrow({ where: { id: firstStock.id } })).toMatchObject({ onHand: 1, reserved: 0 });
    expect(await prisma.stockLot.aggregate({ where: { stockId: firstStock.id }, _sum: { sellableQty: true, damagedQty: true } }))
      .toMatchObject({ _sum: { sellableQty: 1, damagedQty: 2 } });
    expect(await prisma.movement.count({ where: { reference: first.id, kind: { in: ["rto_sellable", "rto_damaged"] } } })).toBe(3);
    expect(await prisma.costIssue.count({ where: { shipmentId: first.id } })).toBe(2);
    expect((await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe("partially_returned");
    expect((await prisma.payment.findFirstOrThrow({ where: { orderId: order.id } })).status).toBe("pending");
    expect((await inventoryValuation(prisma)).warehouses.find(({ warehouseId }) => warehouseId === firstWarehouse.id))
      .toMatchObject({ sellable: 30_000, damaged: 65_000, inTransit: 0 });
    expect(await prisma.financialEvent.count({ where: { kind: { in: ["revenue", "cogs"] }, eventKey: { contains: order.id } } })).toBe(0);

    const single = await prisma.order.create({ data: { number: randomUUID(), status: "pending", riskStatus: "approved",
      paymentMethod: "cod", total: 100_000n, lines: { create: { variantId, quantity: 1 } } }, include: { lines: true } });
    await prisma.$transaction((tx) => reserveOrderStock(tx, single.id, [firstWarehouse.id], null));
    await prisma.order.update({ where: { id: single.id }, data: { status: "packed" } });
    await prisma.payment.create({ data: { orderId: single.id, provider: "cod", reference: single.id, amount: 100_000n, currency: "BDT", status: "pending" } });
    const singleShipment = await (await request(create, "POST", { ...firstInput, orderId: single.id,
      tracking: `MANUAL-C-${suffix}`, lines: [{ orderLineId: single.lines[0].id, quantity: 1 }] }, randomUUID())).json();
    const singleAction = `/admin/shipments/${singleShipment.id}/actions`;
    expect((await request(singleAction, "POST", input, randomUUID())).status).toBe(200);
    expect((await request(singleAction, "POST", rtoStart, randomUUID())).status).toBe(200);
    const singleIssued = await prisma.costIssue.findFirstOrThrow({ where: { shipmentId: singleShipment.id } });
    expect(singleIssued.unitCost).toBe(30_000n);
    const singleInspect = { ...inspect, issues: [{ costIssueId: singleIssued.id, sellable: 1, damaged: 0 }] };
    const inspectGrant = grants.find(({ code }) => code === "quality-control.inspect")!;
    await prisma.rolePermission.deleteMany({ where: { roleId: role.id, permissionId: inspectGrant.id } });
    expect((await request(singleAction, "POST", singleInspect, randomUUID())).status).toBe(403);
    await prisma.rolePermission.create({ data: { roleId: role.id, permissionId: inspectGrant.id } });
    expect(await (await request(singleAction, "POST", singleInspect, randomUUID())).json())
      .toEqual({ id: singleShipment.id, status: "returned", orderStatus: "returned" });
    expect((await prisma.payment.findFirstOrThrow({ where: { orderId: single.id } })).status).toBe("void");
    expect(await prisma.orderEvent.count({ where: { orderId: single.id, status: "rto" } })).toBe(1);

    const complete = await prisma.order.create({ data: {
      number: randomUUID(), status: "pending", riskStatus: "approved", paymentMethod: "cod", customerId: buyer.customer!.id,
      total: 60_000n, shipping: 8000n, tax: 3000n, lines: { create: {
        variantId, quantity: 1, unitPrice: 50_000n, discount: 1000n, tax: 3000n,
      } },
    }, include: { lines: true } });
    await prisma.$transaction((tx) => reserveOrderStock(tx, complete.id, [firstWarehouse.id], null));
    await prisma.order.update({ where: { id: complete.id }, data: { status: "packed" } });
    const dues = await prisma.payment.create({ data: { orderId: complete.id, provider: "cod", reference: complete.id, amount: complete.total!, currency: "BDT", status: "pending" } });
    const finalParcel = await (await request(create, "POST", { ...firstInput, orderId: complete.id,
      tracking: `MANUAL-D-${suffix}`, lines: [{ orderLineId: complete.lines[0].id, quantity: 1 }] }, randomUUID())).json();
    const finalAction = `/admin/shipments/${finalParcel.id}/actions`;
    expect((await request(finalAction, "POST", input, randomUUID())).status).toBe(200);
    const deliveredFinal = await request(finalAction, "POST", {
      ...delivery, evidenceReference: "POD-final", deliveredAt: new Date().toISOString(),
    }, randomUUID());
    expect(deliveredFinal.status).toBe(200);
    expect(await deliveredFinal.json()).toMatchObject({ status: "delivered", orderStatus: "delivered" });
    expect(await prisma.orderEvent.count({ where: { orderId: complete.id, status: "delivered" } })).toBe(1);
    expect(await prisma.notification.count({ where: { userId: buyer.id, channel: "in_app",
      eventKey: { endsWith: `order.delivered:${complete.id}` } } })).toBe(1);
    const earnings = await prisma.financialEvent.findMany({ where: { eventKey: { in: [
      `order:${complete.id}:shipping:revenue`, `shipment:${finalParcel.id}:line:${complete.lines[0].id}:revenue`,
    ] } }, orderBy: { amount: "asc" } });
    expect(earnings.map(({ amount }) => amount)).toEqual([8000n, 49_000n]);
    expect(await prisma.payment.findUniqueOrThrow({ where: { id: dues.id } })).toMatchObject({ status: "pending", collectedAt: null });

    await prisma.rolePermission.deleteMany({ where: { roleId: role.id, permission: { code: "shipments.transition" } } });
    expect((await request(action, "POST", input, dispatchKey)).status).toBe(403);
    expect((await request(`/admin/shipments/${first.id}`)).status).toBe(200);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    await prisma.$disconnect();
  }
});
