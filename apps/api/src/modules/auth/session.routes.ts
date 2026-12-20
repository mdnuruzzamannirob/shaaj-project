import express from "express";
import { rateLimit } from "express-rate-limit";
import type { SessionConfig } from "../../config/jwt.config.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { createSessionBrowserMiddleware } from "./middleware/session-browser.middleware.ts";
import { createSessionController } from "./session.controller.ts";

export function createSessionRouter(prisma: PrismaClient, config: SessionConfig): express.Router {
  const router = express.Router();
  const limit = rateLimit({
    windowMs: 60_000,
    limit: 30,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { error: { code: "RATE_LIMITED", message: "Retry later" } },
  });

  const { browserOrigin, requireCsrf } = createSessionBrowserMiddleware(config);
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
