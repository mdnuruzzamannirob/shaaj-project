import { parseCookie } from "cookie";
import type { RequestHandler } from "express";
import { hasValidCsrfProof } from "../../../common/middleware/csrf.middleware.ts";
import type { SessionConfig } from "../../../config/jwt.config.ts";
import type { PrismaClient } from "../../../generated/prisma/client.ts";
import { readAccessSession } from "../../auth/services/token.service.ts";

const errors = {
  400: { error: { code: "INVALID_INPUT", message: "Check request fields" } },
  403: { error: { code: "ACCESS_DENIED", message: "Access denied" } },
  409: { error: { code: "CONFLICT", message: "Refresh before retrying" } },
  503: { error: { code: "UNAVAILABLE", message: "Privacy preferences are unavailable" } },
};

export function requirePrivacyCustomer(prisma: PrismaClient, config: SessionConfig): RequestHandler {
  return async (request, response, next) => {
    response.set("Cache-Control", "no-store");
    const origin = request.get("origin");
    const write = request.method === "PUT" || request.method === "POST";
    const preflight = request.method === "OPTIONS";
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
      response.set("Access-Control-Allow-Methods", "GET, PUT, POST");
      response.set("Access-Control-Allow-Headers", "X-CSRF-Token, Content-Type, Idempotency-Key");
      response.sendStatus(204);
      return;
    }

    const access = parseCookie(request.get("cookie") ?? "").shaaj_customer_access;
    const session = access ? await readAccessSession(prisma, config.key, access, "CUSTOMER") : null;
    if (!session || (write && !hasValidCsrfProof(request, "CUSTOMER", config.key))) {
      response.status(403).json(errors[403]);
      return;
    }
    response.locals.customerUserId = session.userId;
    response.locals.privacySession = session;
    next();
  };
}
