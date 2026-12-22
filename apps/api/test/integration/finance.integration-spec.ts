import { parseSetCookie } from "cookie";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { expect, test } from "vitest";
import { createApp } from "../../src/app.ts";
import { createPrismaClient } from "../../src/infrastructure/database/prisma.service.ts";
import { createSession } from "../../src/modules/auth/services/session.service.ts";
import { signAccessToken } from "../../src/modules/auth/services/token.service.ts";
import { reserveOrderStock } from "../../src/modules/inventory/services/stock-reservation.service.ts";

const url = process.env.TEST_DATABASE_URL;
if (!url || new URL(url).pathname !== "/shaaj_test") {
  throw new Error("Use the isolated shaaj_test database");
}

const SALE_DAY = "2004-06-15";
const RETURN_DAY = "2004-06-16";
const DELIVERED_AT = "2004-06-15T06:00:00.000Z";
const RETURN_AT = "2004-06-16T06:00:00.000Z";

test("reconciles the ten-shirt receipt, inspection, return, disposal, delivery, expense and fee scenario", async () => {
  const prisma = createPrismaClient(url);
  const previousReturnWindow = process.env.RETURN_WINDOW_DAYS;
  process.env.RETURN_WINDOW_DAYS = "30";
  const key = randomBytes(32);
  const origin = "https://finance-e2e.example.test";
  const customerOrigin = "https://shop-finance-e2e.example.test";
  const server = createApp(prisma, undefined, {
    origins: new Map([
      [origin, "STAFF"],
      [customerOrigin, "CUSTOMER"],
    ]),
    key,
    secureCookies: false,
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1`;
  const cookies = new Map<string, string>();
  let csrf = "";

  async function request(path: string, method = "GET", body?: object, retry = randomUUID(), proof = true) {
    const headers = new Headers({
      Origin: origin,
      Cookie: [...cookies].map(([name, value]) => `${name}=${value}`).join("; "),
    });
    if (proof) headers.set("X-CSRF-Token", csrf);
    if (body) headers.set("Content-Type", "application/json");
    if (method !== "GET") headers.set("Idempotency-Key", retry);
    return fetch(base + path, { method, headers, body: body && JSON.stringify(body) });
  }

  async function expectJson(path: string, method = "GET", body?: object) {
    const response = await request(path, method, body);
    const payload = await response.json();
    expect(response.status, `${method} ${path}: ${JSON.stringify(payload)}`).toBe(200);
    return payload;
  }

  try {
    const permissions = [
      "suppliers.read", "suppliers.create",
      "purchases.read", "purchases.create", "purchases.confirm", "purchases.receive",
      "quality-control.read", "quality-control.inspect", "quality-control.complete",
      "purchase-returns.read", "purchase-returns.create", "purchase-returns.transition",
      "supplier-payables.read",
      "inventory.read", "inventory.damage",
      "orders.transition",
      "shipments.read", "shipments.create", "shipments.transition",
      "payments.read", "payments.reconcile",
      "expenses.read", "expenses.category", "expenses.create", "expenses.post",
      "returns.read", "returns.create", "returns.transition",
      "refunds.read", "refunds.transition",
      "finance.read",
    ];
    const grants = await Promise.all(permissions.map((code) =>
      prisma.permission.upsert({ where: { code }, update: {}, create: { code, description: code } })));
    const role = await prisma.role.create({
      data: { name: randomUUID(), permissions: { create: grants.map(({ id }) => ({ permissionId: id })) } },
    });
    const staffUser = await prisma.user.create({
      data: {
        email: `${randomUUID()}@example.test`, passwordHash: "unused", kind: "STAFF", status: "ACTIVE",
        roles: { create: { roleId: role.id } },
      },
    });
    const { session } = await createSession(prisma, staffUser.id);
    cookies.set("shaaj_staff_access", await signAccessToken(key, staffUser.id, session.id, "STAFF", new Date(Date.now() + 600_000)));
    const csrfResponse = await request("/auth/csrf");
    csrf = (await csrfResponse.json()).csrfToken;
    for (const header of csrfResponse.headers.getSetCookie()) {
      const cookie = parseSetCookie(header);
      if (cookie?.value) cookies.set(cookie.name, cookie.value);
    }

    const suffix = randomUUID();
    const sku = `FIN-SHIRT-${suffix.toUpperCase()}`;
    const product = await prisma.product.create({
      data: {
        slug: `fin-shirt-${suffix}`, names: { en: "Ten-shirt fixture" }, details: {}, descriptions: {},
        variants: { create: { sku, options: { size: "M" }, price: { create: { regular: 50_000n } } } },
      },
      include: { variants: true },
    });
    const variantId = product.variants[0].id;
    const warehouse = await prisma.warehouse.create({
      data: { code: `FIN-${suffix}`, name: "Finance Warehouse", active: true },
    });

    async function warehouseValuation() {
      const valuation = await expectJson("/admin/finance/inventory-valuation");
      const entry = valuation.warehouses.find((item: { warehouseId: string }) => item.warehouseId === warehouse.id);
      expect(entry).toBeDefined();
      return entry;
    }

    // 1. Receive 10 shirts at BDT 300 (30,000 paisa) each into quarantine.
    const supplier = await expectJson("/admin/suppliers", "POST", {
      name: `Shirt Supplier ${suffix}`, phone: "+8801700000001", email: `${suffix}@supplier.test`, active: true,
    });
    const purchase = await expectJson("/admin/purchases", "POST", {
      supplierId: supplier.id, reference: `PO-${suffix}`,
      lineItems: [{ variantId, quantity: 10, cost: 30_000 }],
    });
    const purchaseDetail = await expectJson(`/admin/purchases/${purchase.id}`);
    await expectJson(`/admin/purchases/${purchase.id}/confirm`, "POST", {});
    await expectJson(`/admin/purchases/${purchase.id}/receipts`, "POST", {
      warehouseId: warehouse.id, lineId: purchaseDetail.lineItems[0].id, quantity: 10, reference: `RCV-${suffix}`,
    });
    const lot = await prisma.stockLot.findFirstOrThrow({
      where: { stock: { warehouseId: warehouse.id, variantId } },
    });

    const initialPayables = await expectJson(`/admin/supplier-payables?supplierId=${supplier.id}`);
    expect(initialPayables.items).toEqual([
      expect.objectContaining({ supplierId: supplier.id, liability: 300_000, credits: 0, paid: 0, outstanding: 300_000 }),
    ]);
    expect(await warehouseValuation()).toMatchObject({
      warehouseId: warehouse.id, sellable: 0, quarantine: 300_000, damaged: 0, inTransit: 0, total: 300_000,
    });

    // 2. Inspect 8 sellable and 2 damaged units.
    const inspection = await expectJson("/admin/quality-control/inspections", "POST", {
      lotId: lot.id, quantity: 10,
    });
    await expectJson(`/admin/quality-control/inspections/${inspection.id}/complete`, "POST", {
      accepted: 8, rejected: 2, reason: "Two stitching defects",
    });
    expect(await warehouseValuation()).toMatchObject({
      sellable: 240_000, quarantine: 0, damaged: 60_000, inTransit: 0, total: 300_000,
    });

    // 3. Return 1 damaged unit to supplier (credit BDT 300 → balance BDT 2,700).
    const supplierReturn = await expectJson("/admin/purchase-returns", "POST", {
      supplierId: supplier.id, reason: "Defective unit returned",
      lines: [{ lotId: lot.id, condition: "damaged", quantity: 1 }],
    });
    await expectJson(`/admin/purchase-returns/${supplierReturn.id}/actions`, "POST", {
      action: "approve", reason: "Supplier accepted claim",
    });
    await expectJson(`/admin/purchase-returns/${supplierReturn.id}/actions`, "POST", {
      action: "complete", reason: "Handed over", handoverReference: `PR-HO-${suffix}`,
    });
    const afterReturnPayables = await expectJson(`/admin/supplier-payables?supplierId=${supplier.id}`);
    expect(afterReturnPayables.items).toEqual([
      expect.objectContaining({ supplierId: supplier.id, liability: 300_000, credits: 30_000, paid: 0, outstanding: 270_000 }),
    ]);
    expect(await warehouseValuation()).toMatchObject({
      sellable: 240_000, quarantine: 0, damaged: 30_000, inTransit: 0, total: 270_000,
    });

    // 4. Dispose the remaining damaged unit (stock loss BDT 300).
    const disposal = await expectJson("/admin/inventory/damaged-stock/actions", "POST", {
      lotId: lot.id, action: "dispose", quantity: 1, reason: "Unrepairable defect",
    });
    await prisma.financialEvent.update({
      where: { eventKey: `damage:${disposal.id}:loss` },
      data: { recognizedAt: new Date(DELIVERED_AT) },
    });
    expect(await warehouseValuation()).toMatchObject({
      sellable: 240_000, quarantine: 0, damaged: 0, inTransit: 0, total: 240_000,
    });

    // 5. Place, pack, dispatch and deliver 2 sellable shirts for BDT 500 each via COD.
    const buyer = await prisma.user.create({
      data: {
        email: `${randomUUID()}@example.test`, kind: "CUSTOMER", status: "ACTIVE",
        verifiedAt: new Date(), passwordHash: "unused",
        customer: {
          create: {
            name: "Finance Buyer", phone: "+8801700000002", locale: "en",
            preferences: { emailEnabled: false },
          },
        },
      },
      include: { customer: true },
    });
    const order = await prisma.order.create({
      data: {
        number: `ORD-${suffix}`, status: "pending", riskStatus: "approved", paymentMethod: "cod",
        shipping: 0n, total: 100_000n, customerId: buyer.customer!.id,
        lines: { create: { variantId, sku, quantity: 2, unitPrice: 50_000n, discount: 0n, tax: 0n } },
      },
      include: { lines: true },
    });
    await prisma.$transaction((tx) => reserveOrderStock(tx, order.id, [warehouse.id], null));
    await prisma.order.update({ where: { id: order.id }, data: { status: "confirmed" } });
    await prisma.payment.create({
      data: { orderId: order.id, provider: "cod", reference: order.id, amount: 100_000n, currency: "BDT", status: "pending" },
    });
    await expectJson(`/admin/orders/${order.id}/actions`, "POST", { action: "pack", reason: "Packed for dispatch" });
    const tracking = `MANUAL-${suffix}`;
    const shipment = await expectJson("/admin/shipments", "POST", {
      orderId: order.id, warehouseId: warehouse.id, carrier: "Manual", tracking,
      lines: [{ orderLineId: order.lines[0].id, quantity: 2 }],
    });
    await expectJson(`/admin/shipments/${shipment.id}/actions`, "POST", {
      action: "dispatch", reason: "Handed to courier", evidenceReference: `HO-${suffix}`,
    });
    expect(await warehouseValuation()).toMatchObject({
      sellable: 180_000, quarantine: 0, damaged: 0, inTransit: 60_000, total: 240_000,
    });
    await expectJson(`/admin/shipments/${shipment.id}/actions`, "POST", {
      action: "deliver", reason: "Customer received", evidenceReference: `DEL-${suffix}`, deliveredAt: new Date().toISOString(),
    });
    expect(await warehouseValuation()).toMatchObject({
      sellable: 180_000, quarantine: 0, damaged: 0, inTransit: 0, total: 180_000,
    });

    // 6. Post BDT 200 (20,000 paisa) operating expense.
    const category = await expectJson("/admin/expense-categories", "POST", { name: `Rent ${suffix}` });
    const expense = await expectJson("/admin/expenses", "POST", {
      categoryId: category.id, description: "Monthly utility share", reference: `EXP-${suffix}`,
      amount: 20_000, incurredAt: SALE_DAY,
    });
    await expectJson(`/admin/expenses/${expense.id}/actions`, "POST", { action: "post", reason: "Bill verified" });
    await prisma.financialEvent.update({
      where: { eventKey: `expense:${expense.id}:post` },
      data: { recognizedAt: new Date(DELIVERED_AT) },
    });

    // 7. Record and reconcile BDT 1,000 COD statement with BDT 50 courier fee.
    const batch = await expectJson("/admin/cod-settlements", "POST", {
      carrier: "Manual", reference: `COD-${suffix}`, statementDate: new Date().toISOString().slice(0, 10),
      gross: 100_000, fee: 5_000, net: 95_000,
      lines: [{ tracking, gross: 100_000, fee: 5_000, net: 95_000 }],
    });
    const reconciled = await expectJson(`/admin/cod-settlements/${batch.id}/reconcile`, "POST");
    expect(reconciled).toMatchObject({ status: "reconciled", matched: 1, unmatched: 0 });

    // 8. Execute follow-up return + refund leg while delivery is within the return window.
    const buyerSession = await createSession(prisma, buyer.id);
    const buyerCookies = new Map([["shaaj_customer_access",
      await signAccessToken(key, buyer.id, buyerSession.session.id, "CUSTOMER", new Date(Date.now() + 600_000))]]);
    const buyerCsrfRes = await fetch(`${base}/auth/csrf`, {
      headers: { Origin: customerOrigin, Cookie: [...buyerCookies].map(([n, v]) => `${n}=${v}`).join("; ") },
    });
    const buyerCsrf = (await buyerCsrfRes.json()).csrfToken;
    for (const header of buyerCsrfRes.headers.getSetCookie()) {
      const cookie = parseSetCookie(header);
      if (cookie?.value) buyerCookies.set(cookie.name, cookie.value);
    }
    async function buyerPost(path: string, body: object) {
      const response = await fetch(base + path, {
        method: "POST",
        headers: {
          Origin: customerOrigin,
          "Content-Type": "application/json",
          "X-CSRF-Token": buyerCsrf,
          "Idempotency-Key": randomUUID(),
          Cookie: [...buyerCookies].map(([n, v]) => `${n}=${v}`).join("; "),
        },
        body: JSON.stringify(body),
      });
      const payload = await response.json();
      expect(response.status, `POST ${path}: ${JSON.stringify(payload)}`).toBe(200);
      return payload;
    }

    const customerReturn = await buyerPost("/returns", {
      lineId: order.lines[0].id, quantity: 1, reason: "Wrong size",
    });
    await expectJson(`/admin/returns/${customerReturn.id}/actions`, "POST", {
      action: "approve", reason: "Eligible return",
    });
    await expectJson(`/admin/returns/${customerReturn.id}/actions`, "POST", {
      action: "receive", reason: "Parcel arrived", receivedQuantity: 1,
    });
    await expectJson(`/admin/returns/${customerReturn.id}/actions`, "POST", {
      action: "inspect", reason: "Unworn condition", warehouseId: warehouse.id, sellable: 1, damaged: 0,
    });
    const credits = { merchandiseCredit: 50_000, shippingCredit: 0, taxCredit: 0 };
    const refund = await buyerPost("/refunds", { returnId: customerReturn.id, reason: "Return accepted" });
    await expectJson(`/admin/refunds/${refund.id}/actions`, "POST", {
      action: "approve", reason: "Verified return", ...credits,
    });
    await expectJson(`/admin/refunds/${refund.id}/actions`, "POST", {
      action: "process", reason: "Released for payout",
    });
    const collected = await prisma.payment.findFirstOrThrow({ where: { orderId: order.id } });
    await expectJson(`/admin/refunds/${refund.id}/actions`, "POST", {
      action: "verify", reason: "Refund confirmed",
      reference: `REF_${suffix.replaceAll("-", "")}`,
      sourceReference: (collected.transactionReference ?? collected.reference ?? order.id).replaceAll(/[^A-Za-z0-9_-]/g, ""),
      ...credits,
    });

    // Place this scenario's delivery postings on SALE_DAY and return/refund postings on RETURN_DAY.
    const costIssue = await prisma.costIssue.findFirstOrThrow({ where: { shipmentId: shipment.id } });
    const batchLine = await prisma.codBatchLine.findFirstOrThrow({ where: { batchId: batch.id } });
    await prisma.shipment.update({ where: { id: shipment.id }, data: { deliveredAt: new Date(DELIVERED_AT) } });
    await prisma.financialEvent.updateMany({
      where: {
        OR: [
          { eventKey: { startsWith: `shipment:${shipment.id}:` } },
          { eventKey: `cost-issue:${costIssue.id}:cogs` },
          { eventKey: `cod-batch-line:${batchLine.id}:fee` },
        ],
      },
      data: { recognizedAt: new Date(DELIVERED_AT) },
    });
    await prisma.financialEvent.updateMany({
      where: {
        OR: [
          { eventKey: { endsWith: `:recovery:${customerReturn.id}` } },
          { eventKey: `order-line:${order.lines[0].id}:refund:${refund.id}` },
        ],
      },
      data: { recognizedAt: new Date(RETURN_AT) },
    });

    // 9. Reconcile TC-076 totals for SALE_DAY (before the subsequent return).
    const salePeriod = `from=${SALE_DAY}&to=${SALE_DAY}`;
    expect(await expectJson(`/admin/finance/profit-loss?${salePeriod}`)).toEqual({
      netRevenue: 100_000,
      cogs: 60_000,
      grossProfit: 40_000,
      expenses: 20_000,
      fees: 5_000,
      stockLoss: 30_000,
      operatingProfit: -15_000,
    });
    expect(await expectJson(`/admin/finance/cogs?${salePeriod}`)).toEqual({
      cogs: 60_000,
      rows: [{ sku, deliveredUnits: 2, returnedSellableUnits: 0, netCogs: 60_000 }],
    });
    expect(await expectJson(`/admin/finance/expense-report?${salePeriod}`)).toMatchObject({
      total: 20_000,
      categories: [{ categoryId: category.id, netPosted: 20_000 }],
    });
    const postings = await expectJson(`/admin/finance/postings?${salePeriod}&limit=20`);
    expect(postings.items.map((item: { kind: string }) => item.kind).sort()).toEqual([
      "cogs", "expense", "revenue", "settlement_fee", "stock_loss",
    ]);

    // 10. Reconcile return-day impact, combined period and final inventory/payable balances.
    expect(await expectJson(`/admin/finance/profit-loss?from=${RETURN_DAY}&to=${RETURN_DAY}`)).toEqual({
      netRevenue: -50_000,
      cogs: -30_000,
      grossProfit: -20_000,
      expenses: 0,
      fees: 0,
      stockLoss: 0,
      operatingProfit: -20_000,
    });
    expect(await expectJson(`/admin/finance/cogs?from=${SALE_DAY}&to=${RETURN_DAY}`)).toEqual({
      cogs: 30_000,
      rows: [{ sku, deliveredUnits: 2, returnedSellableUnits: 1, netCogs: 30_000 }],
    });
    expect(await expectJson(`/admin/finance/profit-loss?from=${SALE_DAY}&to=${RETURN_DAY}`)).toEqual({
      netRevenue: 50_000,
      cogs: 30_000,
      grossProfit: 20_000,
      expenses: 20_000,
      fees: 5_000,
      stockLoss: 30_000,
      operatingProfit: -35_000,
    });
    expect(await warehouseValuation()).toMatchObject({
      sellable: 210_000, quarantine: 0, damaged: 0, inTransit: 0, total: 210_000,
    });
    const finalPayables = await expectJson(`/admin/supplier-payables?supplierId=${supplier.id}`);
    expect(finalPayables.items).toEqual([
      expect.objectContaining({ supplierId: supplier.id, liability: 300_000, credits: 30_000, paid: 0, outstanding: 270_000 }),
    ]);
  } finally {
    if (previousReturnWindow === undefined) delete process.env.RETURN_WINDOW_DAYS;
    else process.env.RETURN_WINDOW_DAYS = previousReturnWindow;
    server.close();
    await prisma.$disconnect();
  }
});
