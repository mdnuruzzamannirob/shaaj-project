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
  409: { error: { code: "CONFLICT", message: "Refresh before retrying" } },
};

export function requireAddressesCustomer(prisma: PrismaClient, config: SessionConfig): RequestHandler {
  return async (request, response, next) => {
    response.set("Cache-Control", "no-store");
    const origin = request.get("origin");
    const preflight = request.method === "OPTIONS";
    const write = ["POST", "PATCH", "DELETE"].includes(request.method);
    if (((write || preflight) && !origin) || (origin && config.origins.get(origin) !== "CUSTOMER")) {
      response.status(403).json(errors[403]);
      return;
    }
    if (origin) {
      response.vary("Origin");
      response.set("Access-Control-Allow-Origin", origin);
      response.set("Access-Control-Allow-Credentials", "true");
    }
    if (preflight) {
      response.set("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE");
      response.set("Access-Control-Allow-Headers", "Content-Type, X-CSRF-Token, Idempotency-Key");
      response.sendStatus(204);
      return;
    }

    const token = parseCookie(request.get("cookie") ?? "").shaaj_customer_access;
    const session = token ? await readAccessSession(prisma, config.key, token, "CUSTOMER") : null;
    if (!session || (write && !hasValidCsrfProof(request, "CUSTOMER", config.key))) {
      response.status(403).json(errors[403]);
      return;
    }

    response.locals.addressActor = { userId: session.userId, sessionId: session.id };
    next();
  };
}
