import express from "express";
import { searchablePagination } from "../../common/schemas/pagination.schema.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import type { SessionConfig } from "../auth/session.routes.ts";
import { CartError, ownerFor } from "../cart/cart-owner.ts";
import { listCustomerOrders } from "./services/order-query.service.ts";

const pagination = searchablePagination.omit({ q: true });
const denied = { error: { code: "ACCESS_DENIED", message: "Access denied" } };

export function createCustomerOrdersRouter(prisma: PrismaClient, config: SessionConfig) {
  const router = express.Router();
  router.get("/", async (request, response) => {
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
      const owner = await ownerFor(request, prisma, config);
      if (!owner?.customerId) {
        response.status(403).json(denied);
        return;
      }
      const query = pagination.safeParse(request.query);
      if (!query.success) {
        response.status(400).json({ error: { code: "INVALID_INPUT", message: "Check request fields" } });
        return;
      }
      response.json(await listCustomerOrders(prisma, owner.customerId, query.data.page, query.data.limit));
    } catch (error) {
      if (!(error instanceof CartError)) throw error;
      response.status(403).json(denied);
    }
  });
  return router;
}
