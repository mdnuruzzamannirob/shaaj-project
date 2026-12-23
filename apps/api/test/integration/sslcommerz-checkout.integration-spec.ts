import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { parseSetCookie } from "cookie";
import { expect, test } from "vitest";
import { createApp } from "../../src/app.ts";
import { loadCheckoutPolicy } from "../../src/config/checkout.config.ts";
import { createPrismaClient } from "../../src/infrastructure/database/prisma.service.ts";
import { createSslcommerzProvider } from "../../src/integrations/payment/sslcommerz/sslcommerz.provider.ts";

const connectionString = process.env.TEST_DATABASE_URL;
if (!connectionString || new URL(connectionString).pathname !== "/shaaj_test") throw new Error("Use the isolated shaaj_test database");

test("SSLCommerz sandbox opens a single session and validates IPN independently", async () => {
  const prisma = createPrismaClient(connectionString);
  const suffix = randomUUID();
  const origin = "https://checkout.example.test";
  const hosted = "https://sandbox.sslcommerz.com/gwprocess/v4/checkout.php?fixture=1";
  const callbacks = {
    successUrl: "https://callback.example.test/success",
    failUrl: "https://callback.example.test/fail",
    cancelUrl: "https://callback.example.test/cancel",
    ipnUrl: "https://callback.example.test/ipn",
  };
  const billing = {
    name: "Asha", email: "buyer@example.test", address: "Road 2", city: "Dhaka", postcode: "1205", phone: "+8801700000000",
  };
  const forms: URLSearchParams[] = [];
  const validations: string[] = [];
  let validationReference = "";
  let validationAmount = "27.46";
  const sslcommerz = createSslcommerzProvider({ storeId: "fixture-store", password: "fixture-password", ...callbacks },
    async (input, init) => {
      const endpoint = new URL(String(input));
      if (endpoint.pathname.endsWith("/validator/api/validationserverAPI.php")) {
        expect(endpoint.origin).toBe("https://sandbox.sslcommerz.com");
        expect(init?.redirect).toBe("error");
        expect(endpoint.searchParams.get("store_id")).toBe("fixture-store");
        expect(endpoint.searchParams.get("store_passwd")).toBe("fixture-password");
        const id = endpoint.searchParams.get("val_id")!;
        validations.push(id);
        return Response.json({
          status: id === "second-validation" ? "VALIDATED" : "VALID", APIConnect: "DONE",
          tran_id: validationReference, val_id: id, bank_tran_id: `fixture-bank-${id}`,
          amount: "27.46", currency: "BDT", currency_type: "BDT", currency_amount: validationAmount, risk_level: "1",
        });
      }
      expect(String(input)).toBe("https://sandbox.sslcommerz.com/gwprocess/v4/api.php");
      expect(init?.method).toBe("POST");
      expect(init?.redirect).toBe("error");
      expect(init?.body).toBeInstanceOf(URLSearchParams);
      forms.push(init!.body as URLSearchParams);
      return Response.json({ status: "SUCCESS", sessionkey: "fixture-session", GatewayPageURL: hosted });
    },
  );
  const policy = loadCheckoutPolicy({
    CHECKOUT_TAX_RATE_BP: "200", CHECKOUT_TAX_ROUNDING: "half-up", CHECKOUT_COD_MAX_PAISA: "2000",
  })!;
  const server = createApp(prisma, undefined, {
    origins: new Map([[origin, "CUSTOMER"]]), key: randomBytes(32), secureCookies: false,
  }, undefined, undefined, { ...policy, sslcommerzHoldSeconds: 600 }, { sslcommerz }).listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1`;
  const cookies = new Map<string, string>();
  let csrf: string | undefined;
  async function request(path: string, method: string, body?: object, key?: string) {
    const headers = new Headers({ Origin: origin });
    headers.set("Cookie", [...cookies].map(([name, value]) => `${name}=${value}`).join("; "));
    if (csrf) headers.set("X-CSRF-Token", csrf);
    if (key) headers.set("Idempotency-Key", key);
    if (body) headers.set("Content-Type", "application/json");
    const response = await fetch(base + path, { method, headers, body: body && JSON.stringify(body) });
    for (const header of response.headers.getSetCookie()) {
      const cookie = parseSetCookie(header);
      if (cookie?.value) cookies.set(cookie.name, cookie.value);
    }
    return response;
  }

  try {
    const location = await prisma.location.create({ data: { code: "90", level: "division", name: "SSLCommerz fixture" } });
    const method = await prisma.shippingMethod.create({
      data: { name: "Fixture courier", carrier: "Manual", fee: 700n, active: true,
        zone: { create: { name: "SSLCommerz fixture", active: true, locations: { create: { locationId: location.id } } } } },
    });
    const media = await prisma.media.create({
      data: { objectKey: `sslcommerz/${suffix}`, mime: "image/webp", bytes: 10, altText: "Shirt", variants: [] },
    });
    const product = await prisma.product.create({
      data: { slug: `sslcommerz-${suffix}`, status: "published", publishedAt: new Date(), names: { en: "Shirt" },
        descriptions: {}, details: {}, media: { create: { mediaId: media.id, position: 1 } },
        variants: { create: { sku: `SSL-${suffix.toUpperCase()}`, options: { size: "M" },
          price: { create: { regular: 2006n } } } } },
      select: { variants: { select: { id: true } } },
    });
    const variantId = product.variants[0].id;
    const warehouse = await prisma.warehouse.create({ data: { code: `SSL-${suffix}`, name: "SSLCommerz fixture", active: true } });
    await prisma.stock.create({ data: { variantId, warehouseId: warehouse.id, onHand: 2 } });
    const address = { locationId: location.id, recipient: billing.name, street: billing.address, phone: billing.phone };

    async function place() {
      cookies.clear();
      csrf = undefined;
      csrf = (await (await request("/auth/csrf", "GET")).json()).csrfToken;
      expect((await request(`/cart/items/${variantId}`, "PUT", { quantity: 1 })).status).toBe(200);
      const quote = await request("/checkout/quotes", "POST", { address, methodId: method.id }, randomUUID());
      expect(quote.status).toBe(200);
      const priced = await quote.json();
      expect(priced).toMatchObject({ methods: ["sslcommerz"], total: 2746 });
      const placed = await request("/orders", "POST", { quoteId: priced.id, provider: "sslcommerz" }, randomUUID());
      expect(placed.status).toBe(200);
      const order = await placed.json();
      expect(order).toMatchObject({ status: "awaiting_payment", total: 2746 });
      return order.id as string;
    }
    const disputedOrder = await place();
    const disputedCookies = new Map(cookies);
    const disputedCsrf = csrf;
    const order = await place();
    await prisma.price.update({ where: { variantId }, data: { regular: 12_000n } });

    const path = "/payments/init";
    const key = randomUUID();
    const input = { orderId: order, provider: "sslcommerz", billing };
    expect((await request(path, "POST", { ...input, billing: { ...billing, postcode: "" } }, key)).status).toBe(400);
    const attempts = await Promise.all([request(path, "POST", input, key), request(path, "POST", input, key)]);
    expect(attempts.some(({ status }) => status === 200)).toBe(true);
    expect(attempts.every(({ status }) => status === 200 || status === 409)).toBe(true);
    const result = await attempts.find(({ status }) => status === 200)!.json();
    expect(result).toEqual({ id: expect.any(String), url: hosted, expiresAt: expect.any(String) });
    expect(await (await request(path, "POST", input, key)).json()).toEqual(result);
    expect((await request(path, "POST", { ...input, billing: { ...billing, postcode: "1206" } }, key)).status).toBe(409);
    expect(forms).toHaveLength(1);
    expect(Object.fromEntries(forms[0])).toMatchObject({
      total_amount: "27.46", currency: "BDT", tran_id: expect.stringMatching(/^[a-z0-9]{1,30}$/),
      cus_email: billing.email, cus_postcode: billing.postcode, num_of_item: "1",
      success_url: callbacks.successUrl, ipn_url: callbacks.ipnUrl,
    });
    expect(await prisma.payment.findMany({
      where: { orderId: order }, select: { id: true, provider: true, status: true, amount: true,
        reference: true, gatewaySessionKey: true, verifiedAt: true },
    })).toEqual([{ id: result.id, provider: "sslcommerz", status: "pending", amount: 2746n,
      reference: forms[0].get("tran_id"), gatewaySessionKey: "fixture-session", verifiedAt: null }]);
    expect((await prisma.order.findUniqueOrThrow({ where: { id: order } })).status).toBe("awaiting_payment");

    async function ipn(reference: string, id: string) {
      return fetch(base + "/payments/sslcommerz/callback", {
        method: "POST", body: new URLSearchParams({ tran_id: reference, val_id: id, amount: "1.00", currency: "USD", risk_level: "0" }),
      });
    }
    const reference = forms[0].get("tran_id")!;
    validationReference = "differentorder";
    expect((await ipn(reference, "first-validation")).status).toBe(403);
    expect((await prisma.payment.findUniqueOrThrow({ where: { id: result.id } })).status).toBe("pending");
    validationReference = reference;
    expect((await ipn(reference, "first-validation")).status).toBe(200);
    expect((await ipn(reference, "first-validation")).status).toBe(200);
    expect((await ipn(reference, "unrelated-validation")).status).toBe(403);
    expect(validations).toEqual(["first-validation", "first-validation"]);
    expect(await prisma.payment.findUniqueOrThrow({ where: { id: result.id } })).toMatchObject({
      status: "paid", gatewayValidationId: "first-validation", verifiedAt: expect.any(Date),
    });
    expect(await prisma.order.findUniqueOrThrow({ where: { id: order } })).toMatchObject({
      status: "confirmed", riskStatus: "flagged", expiresAt: null,
    });
    expect(await prisma.orderEvent.count({ where: { orderId: order, status: "confirmed" } })).toBe(1);
    expect(await prisma.reservation.findMany({ where: { line: { orderId: order } }, select: { expiresAt: true, status: true } }))
      .toEqual([{ expiresAt: null, status: "active" }]);

    const cancelKey = randomUUID();
    const cancelBody = { reason: "Customer requested cancellation" };
    expect((await request(`/orders/${order}/cancel`, "POST", cancelBody, cancelKey)).status).toBe(200);
    expect((await request(`/orders/${order}/cancel`, "POST", cancelBody, cancelKey)).status).toBe(200);
    expect(await prisma.payment.findUniqueOrThrow({ where: { id: result.id } }))
      .toMatchObject({ status: "review", reviewReason: "cancellation_refund_review", verifiedAt: expect.any(Date) });
    expect((await prisma.order.findUniqueOrThrow({ where: { id: order } })).status).toBe("confirmed");
    expect(await prisma.reservation.count({ where: { line: { orderId: order }, status: "active" } })).toBe(1);
    expect(await prisma.orderEvent.count({ where: { orderId: order, status: "refund_review_pending" } })).toBe(1);

    cookies.clear();
    for (const [name, value] of disputedCookies) cookies.set(name, value);
    csrf = disputedCsrf;
    expect((await request(path, "POST", { ...input, orderId: disputedOrder }, randomUUID())).status).toBe(200);
    validationReference = forms[1].get("tran_id")!;
    validationAmount = "27.45";
    expect((await ipn(validationReference, "second-validation")).status).toBe(409);
    expect(await prisma.payment.findFirstOrThrow({ where: { orderId: disputedOrder } }))
      .toMatchObject({ status: "review", reviewReason: "verification_mismatch", verifiedAt: null });
    expect((await prisma.order.findUniqueOrThrow({ where: { id: disputedOrder } })).status).toBe("awaiting_payment");
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    await prisma.$disconnect();
  }
});
