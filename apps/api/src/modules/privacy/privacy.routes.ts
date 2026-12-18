import { parseCookie } from "cookie";
import express from "express";
import { z } from "zod";
import { hasValidCsrfProof } from "../../common/middleware/csrf.middleware.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import type { SessionConfig } from "../auth/session.routes.ts";
import { readAccessSession } from "../auth/services/token.service.ts";
import { consentPurposes, PrivacyRequestError, readPreferences, recordPreference } from "./services/consent.service.ts";

const errors = {
  400: { error: { code: "INVALID_INPUT", message: "Check request fields" } },
  403: { error: { code: "ACCESS_DENIED", message: "Access denied" } },
  409: { error: { code: "CONFLICT", message: "Refresh before retrying" } },
  503: { error: { code: "UNAVAILABLE", message: "Privacy preferences are unavailable" } },
};

const body = z.strictObject({
  granted: z.boolean(),
  policyVersion: z.string().min(1).max(60),
});

export function createPrivacyRouter(prisma: PrismaClient, config: SessionConfig): express.Router {
  const router = express.Router();

  router.use(async (request, response, next) => {
    response.set("Cache-Control", "no-store");
    const origin = request.get("origin");
    const write = request.method === "PUT";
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
      response.set("Access-Control-Allow-Methods", "GET, PUT");
      response.set("Access-Control-Allow-Headers", "X-CSRF-Token, Content-Type");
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
    next();
  });

  router.get("/", async (_request, response) => {
    try {
      response.json(await readPreferences(prisma, response.locals.customerUserId));
    } catch (error) {
      if (!(error instanceof PrivacyRequestError)) throw error;
      response.status(error.status).json(errors[error.status]);
    }
  });

  router.put("/consents/:purpose", express.json({ limit: "4kb" }), async (request, response) => {
    const purpose = z.enum(consentPurposes).safeParse(request.params.purpose);
    const preference = body.safeParse(request.body);
    if (!purpose.success || !preference.success) {
      response.status(400).json(errors[400]);
      return;
    }
    try {
      response.json(await recordPreference(prisma, response.locals.customerUserId, purpose.data, preference.data));
    } catch (error) {
      if (!(error instanceof PrivacyRequestError)) throw error;
      response.status(error.status).json(errors[error.status]);
    }
  });

  return router;
}
