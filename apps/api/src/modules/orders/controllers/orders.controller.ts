import { parseCookie } from "cookie";
import type { RequestHandler, Response } from "express";
import { z } from "zod";
import { hasValidCsrfProof } from "../../../common/middleware/csrf.middleware.ts";
import type { CheckoutPolicy } from "../../../config/checkout.config.ts";
import type { SessionConfig } from "../../../config/jwt.config.ts";
import type { Prisma, PrismaClient } from "../../../generated/prisma/client.ts";
import { readAccessSession } from "../../auth/services/token.service.ts";
import { guestCookieName, guestProofHash, guestProofPattern } from "../../cart/cart-merge.service.ts";
import { CartError, ownerFor } from "../../cart/cart-owner.ts";
import { QuoteError } from "../../checkout/services/checkout.service.ts";
import { StockReservationError } from "../../inventory/services/stock-reservation.service.ts";
import { placeOrderInput } from "../schemas/create-order.schema.ts";
import { orderPagination } from "../schemas/filter-orders.schema.ts";
import { guestReceiptCookie, receiptMaxAge, signGuestReceipt, verifyGuestReceipt } from "../services/guest-receipt.service.ts";
import { placeOrder } from "../services/order-placement.service.ts";
import { readOrderReceipt } from "../services/order-query.service.ts";

import { listCustomerOrders } from "../services/order-query.service.ts";

const denied = { error: { code: "ACCESS_DENIED", message: "Access denied" } };

export function createCustomerOrdersController(prisma: PrismaClient, config: SessionConfig) {
  const listOrders: RequestHandler = async (request, response) => {
    response.set("Cache-Control", "no-store");
    response.vary("Origin");
    const origin = request.get("origin");
    if (origin && config.origins.get(origin) !== "CUSTOMER") {
      response.status(403).json(denied);
      return;
    }
    if (origin) {
      response.set("Access-Control-Allow-Origin", origin);
      response.set("Access-Control-Allow-Credentials", "true");
    }
    try {
      const owner = await ownerFor(prisma, config.key, parseCookie(request.get("cookie") ?? ""));
      if (!owner?.customerId) {
        response.status(403).json(denied);
        return;
      }
      const query = orderPagination.safeParse(request.query);
      if (!query.success) {
        response.status(400).json({ error: { code: "INVALID_INPUT", message: "Check request fields" } });
        return;
      }
      response.json(await listCustomerOrders(prisma, owner.customerId, query.data.page, query.data.limit));
    } catch (error) {
      if (!(error instanceof CartError)) throw error;
      response.status(403).json(denied);
    }
  };

  return { listOrders };
}

const errors = {
  400: { error: { code: "INVALID_INPUT", message: "Check request fields" } },
  403: { error: { code: "ACCESS_DENIED", message: "Access denied" } },
  404: { error: { code: "NOT_FOUND", message: "Record unavailable" } },
  409: { error: { code: "CONFLICT", message: "Refresh before retrying" } },
  503: { error: { code: "UNAVAILABLE", message: "Order placement is unavailable" } },
};

const orderIdSchema = z.uuid().transform((value) => value.toLowerCase());

const orderResultId = z.object({ id: orderIdSchema });

const keySchema = z.string().trim().min(1).max(100);

async function issueGuestReceipt(response: Response, config: SessionConfig, orderId: string) {
  const proof = await signGuestReceipt(config, orderId);
  response.cookie(guestReceiptCookie, proof, {
    httpOnly: true, secure: config.secureCookies, sameSite: "lax", maxAge: receiptMaxAge,
    path: `/api/v1/orders/${orderId}`,
  });
}

export function createOrdersController(prisma: PrismaClient, config: SessionConfig, policy?: CheckoutPolicy) {
  const place: RequestHandler = async (request, response) => {
    if (!hasValidCsrfProof(request, "CUSTOMER", config.key)) {
      response.status(403).json(errors[403]);
      return;
    }
    const key = keySchema.safeParse(request.get("Idempotency-Key"));
    const input = placeOrderInput.safeParse(request.body);
    if (!key.success || !input.success) {
      response.status(400).json(errors[400]);
      return;
    }
    try {
      const owner = await ownerFor(prisma, config.key, parseCookie(request.get("cookie") ?? ""));
      if (!owner) throw new QuoteError(403);
      if (!policy) {
        response.status(503).json(errors[503]);
        return;
      }
      const locale = request.acceptsLanguages("en", "bn") === "bn" ? "bn" : "en";
      const result = await placeOrder(prisma, owner, key.data, input.data, policy, locale);
      if (owner.guestHash) await issueGuestReceipt(response, config, orderResultId.parse(result).id);
      response.json(result);
    } catch (error) {
      if (error instanceof CartError) {
        response.status(403).json(errors[403]);
        return;
      }
      if (error instanceof StockReservationError) {
        response.status(409).json(errors[409]);
        return;
      }
      if (!(error instanceof QuoteError)) throw error;
      response.status(error.status).json(errors[error.status]);
    }
  };

  const getReceipt: RequestHandler = async (request, response) => {
    const id = orderIdSchema.safeParse(request.params.id);
    if (!id.success) {
      response.status(400).json(errors[400]);
      return;
    }

    const cookies = parseCookie(request.get("cookie") ?? "");
    const ownership: Prisma.OrderWhereInput[] = [];
    const token = cookies.shaaj_customer_access;
    const session = token ? await readAccessSession(prisma, config.key, token, "CUSTOMER") : null;
    if (session) ownership.push({ customer: { userId: session.userId } });
    if (await verifyGuestReceipt(cookies[guestReceiptCookie], config, id.data)) {
      ownership.push({ guestHash: { not: null } });
    }
    const cartProof = cookies[guestCookieName];
    if (cartProof && guestProofPattern.test(cartProof)) {
      ownership.push({
        guestHash: guestProofHash(cartProof), scopedGuestReceipt: false,
        quote: { cart: { guestExpiresAt: { gt: new Date() } } },
      });
    }
    if (!ownership.length) {
      response.status(403).json(errors[403]);
      return;
    }
    const result = await readOrderReceipt(prisma, id.data, ownership);
    if (!result) {
      response.status(404).json(errors[404]);
      return;
    }
    if (result.legacyGuest) await issueGuestReceipt(response, config, id.data);
    response.json(result.receipt);
  };

  return { place, getReceipt };
}
