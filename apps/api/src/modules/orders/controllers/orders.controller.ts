import { parseCookie } from "cookie";
import type { RequestHandler, Response } from "express";
import { z } from "zod";
import { hasValidCsrfProof } from "../../../common/middleware/csrf.middleware.ts";
import type { CheckoutPolicy } from "../../../config/checkout.config.ts";
import type { SessionConfig } from "../../../config/jwt.config.ts";
import type { PrismaClient } from "../../../generated/prisma/client.ts";
import { CartError, ownerFor } from "../../cart/cart-owner.ts";
import { QuoteError } from "../../checkout/services/checkout.service.ts";
import { StockReservationError } from "../../inventory/services/stock-reservation.service.ts";
import { cancelOrderInput, orderIdempotencyKey } from "../schemas/cancel-order.schema.ts";
import { placeOrderInput } from "../schemas/create-order.schema.ts";
import { orderIdSchema, orderPagination } from "../schemas/filter-orders.schema.ts";
import { guestReceiptCookie, receiptMaxAge, signGuestReceipt } from "../services/guest-receipt.service.ts";
import { cancelOrder, OrderCancellationError } from "../services/order-cancellation.service.ts";
import { readOrderInvoice } from "../services/order-invoice.service.ts";
import { placeOrder } from "../services/order-placement.service.ts";
import { listCustomerOrders, readOrderReceipt, readShopperOrderOwnership } from "../services/order-query.service.ts";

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

const orderResultId = z.object({ id: orderIdSchema });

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
    const key = orderIdempotencyKey.safeParse(request.get("Idempotency-Key"));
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

  const readOwnedOrder = (read: typeof readOrderReceipt | typeof readOrderInvoice): RequestHandler => async (request, response) => {
    const id = orderIdSchema.safeParse(request.params.id);
    if (!id.success) {
      response.status(400).json(errors[400]);
      return;
    }

    const cookies = parseCookie(request.get("cookie") ?? "");
    const ownership = await readShopperOrderOwnership(prisma, config, id.data, cookies);
    if (!ownership.length) {
      response.status(403).json(errors[403]);
      return;
    }
    const result = await read(prisma, id.data, ownership);
    if (!result) {
      response.status(404).json(errors[404]);
      return;
    }
    if (result.legacyGuest) await issueGuestReceipt(response, config, id.data);
    response.json(result.body);
  };

  const cancel: RequestHandler = async (request, response) => {
    if (!hasValidCsrfProof(request, "CUSTOMER", config.key)) {
      response.status(403).json(errors[403]);
      return;
    }
    const id = orderIdSchema.safeParse(request.params.id);
    const key = orderIdempotencyKey.safeParse(request.get("Idempotency-Key"));
    const input = cancelOrderInput.safeParse(request.body);
    if (!id.success || !key.success || !input.success) {
      response.status(400).json(errors[400]);
      return;
    }
    const cookies = parseCookie(request.get("cookie") ?? "");
    const ownership = await readShopperOrderOwnership(prisma, config, id.data, cookies);
    if (!ownership.length) {
      response.status(403).json(errors[403]);
      return;
    }
    try {
      await cancelOrder(prisma, id.data, key.data, input.data.reason, { ownership });
      response.json({ message: "Request accepted" });
    } catch (error) {
      if (!(error instanceof OrderCancellationError)) throw error;
      response.status(error.status).json(errors[error.status]);
    }
  };

  return { place, cancel, getReceipt: readOwnedOrder(readOrderReceipt), getInvoice: readOwnedOrder(readOrderInvoice) };
}
