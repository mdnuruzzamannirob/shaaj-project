import express from "express";
import { rateLimit } from "express-rate-limit";
import { hasValidCsrfProof } from "../../common/middleware/csrf.middleware.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import {
  type AccountKind
} from "./services/token.service.ts";
import { createSessionController } from "./session.controller.ts";

import type { SessionConfig } from "../../config/jwt.config.ts";
export type { SessionConfig } from "../../config/jwt.config.ts";
const accessError = { error: { code: "ACCESS_DENIED", message: "Access denied" } };

export function createSessionRouter(prisma: PrismaClient, config: SessionConfig): express.Router {
  const router = express.Router();
  const limit = rateLimit({
    windowMs: 60_000,
    limit: 30,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { error: { code: "RATE_LIMITED", message: "Retry later" } },
  });

  function browserOrigin(request: express.Request, response: express.Response, next: express.NextFunction) {
    const origin = request.get("origin");
    const kind = origin ? config.origins.get(origin) : undefined;
    if (!origin || !kind) {
      response.status(403).json(accessError);
      return;
    }

    response.vary("Origin");
    response.set("Access-Control-Allow-Origin", origin);
    response.set("Access-Control-Allow-Credentials", "true");
    response.set("Cache-Control", "no-store");
    response.locals.accountKind = kind;
    next();
  }

  function requireCsrf(request: express.Request, response: express.Response, next: express.NextFunction) {
    const kind = response.locals.accountKind as AccountKind;
    if (!hasValidCsrfProof(request, kind, config.key)) {
      response.status(403).json(accessError);
      return;
    }
    next();
  }

  const controller = createSessionController(prisma, config);
  router.options(["/csrf", "/me", "/login", "/staff/login", "/refresh", "/logout"], browserOrigin, (_request, response) => {
    response.set("Access-Control-Allow-Methods", "GET, POST");
    response.set("Access-Control-Allow-Headers", "Content-Type, X-CSRF-Token");
    response.sendStatus(204);
  });

  router.get("/csrf", browserOrigin, limit, controller.getCsrf);

  router.get("/me", browserOrigin, limit, controller.getSession);

  const json = express.json({ limit: "8kb" });
  router.post("/login", browserOrigin, limit, requireCsrf, json, controller.login("CUSTOMER"));
  router.post("/staff/login", browserOrigin, limit, requireCsrf, json, controller.login("STAFF"));

  router.post("/refresh", browserOrigin, limit, requireCsrf, controller.refresh);

  router.post("/logout", browserOrigin, limit, requireCsrf, controller.logout);

  return router;
}
