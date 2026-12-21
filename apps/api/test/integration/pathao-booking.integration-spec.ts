import { parseSetCookie } from "cookie";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { expect, test } from "vitest";
import { createApp } from "../../src/app.ts";
import {
  loadPathaoSandbox,
  loadSteadfast,
} from "../../src/config/shipping.config.ts";
import { createPrismaClient } from "../../src/infrastructure/database/prisma.service.ts";
import { createPathaoSandboxProvider } from "../../src/integrations/shipping/pathao/pathao.provider.ts";
import { createRedxSandboxProvider } from "../../src/integrations/shipping/redx/redx.provider.ts";
import { createSteadfastProvider } from "../../src/integrations/shipping/steadfast/steadfast.provider.ts";
import { createSession } from "../../src/modules/auth/services/session.service.ts";
import { signAccessToken } from "../../src/modules/auth/services/token.service.ts";
import { reserveOrderStock } from "../../src/modules/inventory/services/stock-reservation.service.ts";

const url = process.env.TEST_DATABASE_URL;
if (!url || new URL(url).pathname !== "/shaaj_test")
  throw new Error("Use the isolated shaaj_test database");

test("Pathao, Steadfast and REDX bookings use frozen amounts and preserve uncertain external outcomes", async () => {
  const prisma = createPrismaClient(url);
  const key = randomBytes(32);
  const origin = "https://pathao.example.test";
  const warehouseId = randomUUID();
  let mode = "ok";
  let status = "Pending";
  let grants = 0;
  let trackingCalls = 0;
  let expireToken = false;
  let firstTracking = "";
  let onBook: (() => Promise<void>) | undefined;
  const bookings: Record<string, unknown>[] = [];
  const references = new Map<string, string>();
  const pathao = createPathaoSandboxProvider(
    {
      clientId: "fixture-id",
      clientSecret: "fixture-secret",
      username: "fixture-user",
      password: "fixture-password",
      stores: new Map([[warehouseId, 2]]),
    },
    async (input, init) => {
      const endpoint = new URL(String(input));
      expect(endpoint.origin).toBe("https://courier-api-sandbox.pathao.com");
      expect(init?.redirect).toBe("error");
      if (endpoint.pathname.endsWith("issue-token")) {
        grants++;
        return Response.json({
          access_token: `fixture-${grants}`,
          token_type: "Bearer",
          expires_in: 432000,
        });
      }
      if (endpoint.pathname.endsWith("/info")) {
        trackingCalls++;
        if (expireToken) {
          expireToken = false;
          return Response.json({}, { status: 401 });
        }
        const tracking = decodeURIComponent(
          endpoint.pathname.split("/").at(-2)!,
        );
        return Response.json({
          type: "success",
          code: 200,
          data: {
            consignment_id: tracking,
            merchant_order_id: references.get(tracking),
            order_status: status,
          },
        });
      }
      expect(endpoint.pathname).toBe("/aladdin/api/v1/orders");
      const body = JSON.parse(String(init?.body));
      bookings.push(body);
      if (mode === "uncertain") throw new Error("Interrupted after submission");
      if (mode === "rejected")
        return Response.json({ code: 422 }, { status: 422 });
      if (onBook) {
        const call = onBook;
        onBook = undefined;
        await call();
      }
      const tracking =
        mode === "collision" ? firstTracking : `PTH-${body.merchant_order_id}`;
      if (!firstTracking) firstTracking = tracking;
      references.set(tracking, body.merchant_order_id);
      return Response.json({
        type: "success",
        code: 200,
        data: {
          consignment_id: tracking,
          merchant_order_id:
            mode === "foreign" ? "different-order" : body.merchant_order_id,
          order_status: "Pending",
        },
      });
    },
  );
  const steadfastBookings: Record<string, unknown>[] = [];
  let steadfastInvoice = "";
  let interruptSteadfast = false;
  const steadfast = createSteadfastProvider(
    { apiKey: "test-key", secretKey: "test-secret", warehouseId },
    async (input, init) => {
      const endpoint = new URL(String(input));
      expect(endpoint.origin).toBe("https://portal.packzy.com");
      expect(new Headers(init?.headers).get("Api-Key")).toBe("test-key");
      if (init?.method === "POST") {
        expect(endpoint.pathname).toBe("/api/v1/create_order");
        const body = JSON.parse(String(init.body));
        steadfastBookings.push(body);
        steadfastInvoice = body.invoice;
        if (interruptSteadfast) throw new Error("Connection interrupted");
        return Response.json({
          status: 200,
          consignment: {
            consignment_id: 123,
            invoice: body.invoice,
            tracking_code: "fixture",
            status: "in_review",
          },
        });
      }
      if (endpoint.pathname !== `/api/v1/status_by_invoice/${steadfastInvoice}`)
        return Response.json({}, { status: 404 });
      return Response.json({ status: 200, delivery_status: "delivered" });
    },
  );
  const redxBookings: Record<string, unknown>[] = [];
  const redxReferences = new Map<string, string>();
  let failRedxInfo = false;
  const redx = createRedxSandboxProvider({ token: "sandbox-fixture", stores: new Map([[warehouseId, 17]]) }, async (input, init) => {
    const endpoint = new URL(String(input));
    expect(endpoint.origin).toBe("https://sandbox.redx.com.bd");
    expect(new Headers(init?.headers).get("API-ACCESS-TOKEN")).toBe("Bearer sandbox-fixture");
    if (init?.method === "POST") {
      expect(endpoint.pathname).toBe("/v1.0.0-beta/parcel");
      const body = JSON.parse(String(init.body));
      redxBookings.push(body);
      const tracking = `REDX-${body.merchant_invoice_id}`;
      redxReferences.set(tracking, body.merchant_invoice_id);
      return Response.json({ tracking_id: tracking });
    }
    const tracking = endpoint.pathname.split("/").at(-1)!;
    expect(endpoint.pathname).toBe(`/v1.0.0-beta/parcel/info/${tracking}`);
    if (failRedxInfo) return Response.json({}, { status: 503 });
    return Response.json({ parcel: { tracking_id: tracking, merchant_invoice_id: redxReferences.get(tracking), status: "pickup-pending" } });
  });
  const server = createApp(
    prisma,
    undefined,
    {
      origins: new Map([[origin, "STAFF"]]),
      key,
      secureCookies: false,
    },
    undefined,
    undefined,
    undefined,
    undefined,
    { pathao, steadfast, redx },
  ).listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1`;
  const cookies = new Map<string, string>();
  let csrf = "";
  async function request(
    path: string,
    method = "GET",
    body?: object,
    retry?: string,
    proof = true,
  ) {
    const headers = new Headers({
      Origin: origin,
      Cookie: [...cookies]
        .map(([name, value]) => `${name}=${value}`)
        .join("; "),
    });
    if (proof) headers.set("X-CSRF-Token", csrf);
    if (body) headers.set("Content-Type", "application/json");
    if (retry) headers.set("Idempotency-Key", retry);
    return fetch(base + path, {
      method,
      headers,
      body: body && JSON.stringify(body),
    });
  }
  try {
    expect(loadPathaoSandbox({})).toBeUndefined();
    expect(() =>
      loadPathaoSandbox({ PATHAO_SANDBOX_ENABLED: "true" }),
    ).toThrow();
    expect(() =>
      loadPathaoSandbox({ PATHAO_SANDBOX_ENABLED: "production" }),
    ).toThrow();
    const permissions = await Promise.all(
      [
        "shipments.read",
        "shipments.create",
        "shipments.transition",
        "shipping.sync",
      ].map((code) =>
        prisma.permission.upsert({
          where: { code },
          update: {},
          create: { code, description: code },
        }),
      ),
    );
    const role = await prisma.role.create({
      data: {
        name: randomUUID(),
        permissions: {
          create: permissions.map(({ id }) => ({ permissionId: id })),
        },
      },
    });
    const user = await prisma.user.create({
      data: {
        email: `${randomUUID()}@example.test`,
        passwordHash: "unused",
        kind: "STAFF",
        status: "ACTIVE",
        roles: { create: { roleId: role.id } },
      },
    });
    const { session } = await createSession(prisma, user.id);
    cookies.set(
      "shaaj_staff_access",
      await signAccessToken(
        key,
        user.id,
        session.id,
        "STAFF",
        new Date(Date.now() + 600_000),
      ),
    );
    const csrfResponse = await request("/auth/csrf");
    csrf = (await csrfResponse.json()).csrfToken;
    for (const header of csrfResponse.headers.getSetCookie()) {
      const cookie = parseSetCookie(header);
      if (cookie?.value) cookies.set(cookie.name, cookie.value);
    }
    const suffix = randomUUID();
    const product = await prisma.product.create({
      data: {
        slug: `pathao-${suffix}`,
        names: {},
        descriptions: {},
        details: {},
        variants: {
          create: { sku: `PATHAO-${suffix.toUpperCase()}`, options: {} },
        },
      },
      include: { variants: true },
    });
    const variantId = product.variants[0].id;
    await prisma.warehouse.create({
      data: {
        id: warehouseId,
        code: suffix,
        name: "Provider fixture",
        active: true,
      },
    });
    const stock = await prisma.stock.create({
      data: { variantId, warehouseId, onHand: 20 },
    });
    async function fixture(method = "cod", amount = 90_000n, quantity = 1) {
      const order = await prisma.order.create({
        data: {
          number: randomUUID(),
          status: "pending",
          riskStatus: "approved",
          total: amount,
          paymentMethod: method,
          address: {
            recipient: "Frozen Buyer",
            phone: "+8801700000000",
            street: "Frozen synthetic delivery address, Dhaka",
          },
          lines: { create: { variantId, quantity } },
        },
        include: { lines: true },
      });
      await prisma.$transaction((tx) =>
        reserveOrderStock(tx, order.id, [warehouseId], null),
      );
      await prisma.order.update({
        where: { id: order.id },
        data: { status: "packed" },
      });
      await prisma.payment.create({
        data: {
          orderId: order.id,
          provider: method,
          reference: method === "cod" ? order.id : randomUUID(),
          amount,
          currency: "BDT",
          status: method === "cod" ? "pending" : "paid",
          verifiedAt: method === "cod" ? null : new Date(),
          transactionReference: method === "cod" ? null : randomUUID(),
        },
      });
      return {
        orderId: order.id,
        warehouseId,
        carrier: "Pathao",
        recipientCityId: 1,
        recipientZoneId: 1,
        lines: [{ orderLineId: order.lines[0].id, quantity }],
      };
    }
    const create = "/admin/shipments";
    const input = await fixture();
    const retry = randomUUID();
    const attempts = await Promise.all([
      request(create, "POST", input, retry),
      request(create, "POST", input, retry),
    ]);
    expect(attempts.some(({ status }) => status === 200)).toBe(true);
    expect(
      attempts.every(({ status }) => status === 200 || status === 409),
    ).toBe(true);
    const opened = await attempts.find(({ status }) => status === 200)!.json();
    expect(await (await request(create, "POST", input, retry)).json()).toEqual(
      opened,
    );
    expect(bookings).toHaveLength(1);
    expect(bookings[0]).toMatchObject({
      store_id: 2,
      merchant_order_id: opened.id,
      amount_to_collect: 900,
      recipient_name: "Frozen Buyer",
      recipient_phone: "01700000000",
      recipient_address: "Frozen synthetic delivery address, Dhaka",
      delivery_type: 48,
      item_type: 2,
      item_weight: 0.5,
    });
    expect(
      (await request(create, "POST", { ...input, recipientZoneId: 2 }, retry))
        .status,
    ).toBe(409);
    expect(
      (
        await request(
          create,
          "POST",
          { ...input, amount_to_collect: 1 },
          randomUUID(),
        )
      ).status,
    ).toBe(400);
    status = "Delivered";
    expireToken = true;
    const syncKey = randomUUID();
    const sync = `/admin/shipments/${opened.id}/sync`;
    expect(
      await (await request(sync, "POST", undefined, syncKey)).json(),
    ).toMatchObject({
      status: "packed",
      providerStatus: "Delivered",
      tracking: opened.tracking,
    });
    expect(grants).toBe(2);
    expect(trackingCalls).toBe(2);
    expect((await request(sync, "POST", undefined, syncKey)).status).toBe(200);
    expect(trackingCalls).toBe(2);
    expect(
      (await prisma.shipment.findUniqueOrThrow({ where: { id: opened.id } }))
        .status,
    ).toBe("packed");
    expect(
      (await prisma.order.findUniqueOrThrow({ where: { id: input.orderId } }))
        .status,
    ).toBe("packed");
    const fractional = await fixture("cod", 90_001n);
    expect(
      (await request(create, "POST", fractional, randomUUID())).status,
    ).toBe(409);
    const partial = await fixture("cod", 90_000n, 2);
    expect(
      (
        await request(
          create,
          "POST",
          { ...partial, lines: [{ ...partial.lines[0], quantity: 1 }] },
          randomUUID(),
        )
      ).status,
    ).toBe(409);
    const prepaid = await fixture("bkash", 90_001n, 2);
    expect(
      (
        await request(
          create,
          "POST",
          { ...prepaid, lines: [{ ...prepaid.lines[0], quantity: 1 }] },
          randomUUID(),
        )
      ).status,
    ).toBe(200);
    expect(bookings.at(-1)).toMatchObject({ amount_to_collect: 0 });

    expect(loadSteadfast({})).toBeUndefined();
    expect(() => loadSteadfast({ STEADFAST_ENABLED: "true" })).toThrow();
    async function steadfastPlan() {
      const { orderId, lines } = await fixture();
      return { orderId, warehouseId, lines, carrier: "Steadfast" };
    }
    const steadfastInput = await steadfastPlan();
    const steadfastKey = randomUUID();
    const steady = await request(create, "POST", steadfastInput, steadfastKey);
    expect(steady.status).toBe(200);
    const booked = await steady.json();
    expect(booked.tracking).toBe(booked.id);
    expect(
      await (
        await request(create, "POST", steadfastInput, steadfastKey)
      ).json(),
    ).toEqual(booked);
    expect(steadfastBookings).toEqual([
      {
        invoice: booked.id,
        recipient_name: "Frozen Buyer",
        recipient_phone: "01700000000",
        recipient_address: "Frozen synthetic delivery address, Dhaka",
        cod_amount: 900,
      },
    ]);
    expect(
      await (
        await request(
          `/admin/shipments/${booked.id}/sync`,
          "POST",
          undefined,
          randomUUID(),
        )
      ).json(),
    ).toMatchObject({ status: "packed", providerStatus: "delivered" });

    interruptSteadfast = true;
    const interrupted = await steadfastPlan();
    const interruptedKey = randomUUID();
    expect(
      (await request(create, "POST", interrupted, interruptedKey)).status,
    ).toBe(503);
    const held = await prisma.shipment.findFirstOrThrow({
      where: { orderId: interrupted.orderId },
    });
    expect(held).toMatchObject({
      carrier: "Steadfast",
      status: "booking_review",
    });
    expect(
      (await request(create, "POST", interrupted, randomUUID())).status,
    ).toBe(409);
    const action = `/admin/shipments/${held.id}/actions`;
    const actionInput = {
      action: "reconcile-booking",
      reason: "Merchant verified",
      tracking: held.id,
    };
    expect(
      (
        await request(
          action,
          "POST",
          { ...actionInput, tracking: booked.id },
          randomUUID(),
        )
      ).status,
    ).toBe(503);
    expect(
      (await request(action, "POST", actionInput, randomUUID())).status,
    ).toBe(200);
    expect(steadfastBookings).toHaveLength(2);

    async function redxPlan() {
      const { orderId, lines } = await fixture();
      return { orderId, warehouseId, lines, carrier: "REDX", deliveryAreaId: 12,
        deliveryArea: "Mirpur", weightGrams: 500, declaredValueTaka: 850 };
    }
    const redxInput = await redxPlan();
    const redxKey = randomUUID();
    const redxCreated = await request(create, "POST", redxInput, redxKey);
    expect(redxCreated.status).toBe(200);
    const redxParcel = await redxCreated.json();
    expect(await (await request(create, "POST", redxInput, redxKey)).json()).toEqual(redxParcel);
    expect(redxBookings).toEqual([{
      pickup_store_id: 17, merchant_invoice_id: redxParcel.id, customer_name: "Frozen Buyer",
      customer_phone: "01700000000", customer_address: "Frozen synthetic delivery address, Dhaka",
      delivery_area: "Mirpur", delivery_area_id: 12, cash_collection_amount: "900", parcel_weight: "500", value: "850",
    }]);
    expect(await (await request(`/admin/shipments/${redxParcel.id}/sync`, "POST", undefined, randomUUID())).json())
      .toMatchObject({ status: "packed", providerStatus: "pickup-pending" });

    failRedxInfo = true;
    const redxPending = await redxPlan();
    expect((await request(create, "POST", redxPending, randomUUID())).status).toBe(503);
    const redxReview = await prisma.shipment.findFirstOrThrow({ where: { orderId: redxPending.orderId } });
    expect(redxReview).toMatchObject({ carrier: "REDX", status: "booking_review" });
    expect((await request(create, "POST", redxPending, randomUUID())).status).toBe(409);
    failRedxInfo = false;
    const redxAction = `/admin/shipments/${redxReview.id}/actions`;
    const redxRecovery = { action: "reconcile-booking", reason: "Merchant verified", tracking: `REDX-${redxReview.id}` };
    expect((await request(redxAction, "POST", { ...redxRecovery, tracking: redxParcel.tracking }, randomUUID())).status).toBe(503);
    expect((await request(redxAction, "POST", redxRecovery, randomUUID())).status).toBe(200);
    expect(redxBookings).toHaveLength(2);

    mode = "uncertain";
    const uncertain = await fixture();
    const uncertainKey = randomUUID();
    expect(
      (await request(create, "POST", uncertain, uncertainKey)).status,
    ).toBe(503);
    const review = await prisma.shipment.findFirstOrThrow({
      where: { orderId: uncertain.orderId },
    });
    expect(review).toMatchObject({
      status: "booking_review",
      providerState: "review",
      tracking: null,
    });
    const calls = bookings.length;
    expect(
      (await request(create, "POST", uncertain, uncertainKey)).status,
    ).toBe(409);
    expect(
      (await request(create, "POST", uncertain, randomUUID())).status,
    ).toBe(409);
    expect(bookings).toHaveLength(calls);
    references.set(`REC-${review.id}`, review.id);
    const reconciliation = {
      action: "reconcile-booking",
      reason: "Verified merchant dashboard reference",
      tracking: `REC-${review.id}`,
    };
    const reconcileKey = randomUUID();
    expect(
      (
        await request(
          `/admin/shipments/${review.id}/actions`,
          "POST",
          { ...reconciliation, tracking: "foreign-reference" },
          randomUUID(),
        )
      ).status,
    ).toBe(503);
    expect(
      (
        await request(
          `/admin/shipments/${review.id}/actions`,
          "POST",
          reconciliation,
          reconcileKey,
        )
      ).status,
    ).toBe(200);
    expect(
      (
        await request(
          `/admin/shipments/${review.id}/actions`,
          "POST",
          reconciliation,
          reconcileKey,
        )
      ).status,
    ).toBe(200);
    expect(
      (await request(create, "POST", uncertain, uncertainKey)).status,
    ).toBe(200);
    expect(bookings).toHaveLength(calls);
    expect(
      (
        await request(
          `/admin/shipments/${opened.id}/actions`,
          "POST",
          {
            action: "cancel",
            reason: "Cannot void an external booking locally",
          },
          randomUUID(),
        )
      ).status,
    ).toBe(409);
    expect(
      await prisma.costIssue.count({ where: { shipmentId: review.id } }),
    ).toBe(0);
    mode = "rejected";
    const rejected = await fixture();
    expect((await request(create, "POST", rejected, randomUUID())).status).toBe(
      503,
    );
    expect(
      await prisma.shipment.findFirstOrThrow({
        where: { orderId: rejected.orderId },
      }),
    ).toMatchObject({ status: "cancelled", providerState: "failed" });
    mode = "ok";
    expect((await request(create, "POST", rejected, randomUUID())).status).toBe(
      200,
    );
    for (const failure of ["foreign", "collision"]) {
      mode = failure;
      const disputed = await fixture();
      expect(
        (await request(create, "POST", disputed, randomUUID())).status,
      ).toBe(503);
      expect(
        await prisma.shipment.findFirstOrThrow({
          where: { orderId: disputed.orderId },
        }),
      ).toMatchObject({
        status: "booking_review",
        providerState: "review",
        tracking: null,
      });
    }
    mode = "ok";
    // A grant withdrawn during the remote request denies the response but retains known booking evidence.
    const createPermission = permissions.find(
      ({ code }) => code === "shipments.create",
    )!;
    onBook = async () => {
      await prisma.rolePermission.deleteMany({
        where: { roleId: role.id, permissionId: createPermission.id },
      });
    };
    const withdrawn = await fixture();
    expect(
      (await request(create, "POST", withdrawn, randomUUID())).status,
    ).toBe(403);
    expect(
      await prisma.shipment.findFirstOrThrow({
        where: { orderId: withdrawn.orderId },
      }),
    ).toMatchObject({
      providerState: "booked",
      status: "packed",
      tracking: expect.any(String),
    });
    await prisma.rolePermission.create({
      data: { roleId: role.id, permissionId: createPermission.id },
    });
    const old = await fixture();
    const manualInput = {
      orderId: old.orderId,
      warehouseId,
      carrier: "Manual",
      tracking: `LEGACY-${suffix}`,
      lines: old.lines,
    };
    const manual = await prisma.shipment.create({
      data: {
        orderId: old.orderId,
        warehouseId,
        carrier: "Manual",
        tracking: manualInput.tracking,
        status: "packed",
        lines: { create: old.lines },
      },
    });
    const oldKey = randomUUID();
    await prisma.idempotency.create({
      data: {
        scope: `shipment-create:${user.id}:${old.orderId}`,
        key: oldKey,
        requestHash: createHash("sha256")
          .update(JSON.stringify(manualInput))
          .digest("hex"),
        result: { id: manual.id, status: "packed" },
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    expect(
      await (await request(create, "POST", manualInput, oldKey)).json(),
    ).toEqual({ id: manual.id, status: "packed" });
    expect(
      (await prisma.stock.findUniqueOrThrow({ where: { id: stock.id } }))
        .onHand,
    ).toBe(20);
    await prisma.rolePermission.deleteMany({
      where: { roleId: role.id, permission: { code: "shipping.sync" } },
    });
    expect((await request(sync, "POST", undefined, syncKey)).status).toBe(403);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
    await prisma.$disconnect();
  }
});
