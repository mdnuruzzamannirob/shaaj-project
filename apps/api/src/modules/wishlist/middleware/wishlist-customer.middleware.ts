import { parseCookie } from "cookie";
import type { RequestHandler } from "express";
import { hasValidCsrfProof } from "../../../common/middleware/csrf.middleware.ts";
import type { SessionConfig } from "../../../config/jwt.config.ts";
import type { PrismaClient } from "../../../generated/prisma/client.ts";
import { readAccessSession } from "../../auth/services/token.service.ts";

const errors = {
  400: { error: { code: "INVALID_INPUT", message: "Check request fields" } },
  403: { error: { code: "ACCESS_DENIED", message: "Access denied" } },
  404: { error: { code: "NOT_FOUND", message: "Record unavailable" } },
};

export function requireWishlistCustomer(prisma: PrismaClient, config: SessionConfig): RequestHandler {
  return async (request, response, next) => {
    response.set("Cache-Control", "no-store");
    response.vary("Origin");
    const origin = request.get("origin");
    const write = request.method === "PUT" || request.method === "DELETE";
    const preflight = request.method === "OPTIONS";
    if (((write || preflight) && !origin) || (origin && config.origins.get(origin) !== "CUSTOMER")) {
      response.status(403).json(errors[403]);
      return;
    }
    if (origin) {
      response.set("Access-Control-Allow-Origin", origin);
      response.set("Access-Control-Allow-Credentials", "true");
    }
    if (preflight) {
      response.set("Access-Control-Allow-Methods", "GET, PUT, DELETE");
      response.set("Access-Control-Allow-Headers", "X-CSRF-Token");
      response.sendStatus(204);
      return;
    }

    const access = parseCookie(request.get("cookie") ?? "").shaaj_customer_access;
    const session = access ? await readAccessSession(prisma, config.key, access, "CUSTOMER") : null;
    if (!session || (write && !hasValidCsrfProof(request, "CUSTOMER", config.key))) {
      response.status(403).json(errors[403]);
      return;
    }
    const customer = await prisma.customer.findUnique({
      where: { userId: session.userId },
      select: { id: true },
    });
    if (!customer) {
      response.status(403).json(errors[403]);
      return;
    }
    response.locals.customerId = customer.id;
    next();
  };
}
