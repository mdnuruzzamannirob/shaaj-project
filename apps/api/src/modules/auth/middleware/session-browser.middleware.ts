import type { RequestHandler } from "express";
import { hasValidCsrfProof } from "../../../common/middleware/csrf.middleware.ts";
import type { SessionConfig } from "../../../config/jwt.config.ts";
import type { AccountKind } from "../services/token.service.ts";

const accessError = { error: { code: "ACCESS_DENIED", message: "Access denied" } };

export function createSessionBrowserMiddleware(config: SessionConfig) {
  const browserOrigin: RequestHandler = (request, response, next) => {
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
  };

  const requireCsrf: RequestHandler = (request, response, next) => {
    const kind = response.locals.accountKind as AccountKind;
    if (!hasValidCsrfProof(request, kind, config.key)) {
      response.status(403).json(accessError);
      return;
    }
    next();
  };

  return { browserOrigin, requireCsrf };
}
