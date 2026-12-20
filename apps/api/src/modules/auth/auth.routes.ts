import express from "express";
import { rateLimit } from "express-rate-limit";
import type { SessionConfig } from "../../config/jwt.config.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { createAuthController } from "./auth.controller.ts";
import { customerAccountCors } from "./middleware/customer-account-cors.middleware.ts";
import type { VerificationDelivery } from "./services/email-verification.service.ts";

function limitAuthAttempts() {
  return rateLimit({
    windowMs: 60_000,
    limit: 10,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { error: { code: "RATE_LIMITED", message: "Retry later" } },
  });
}

export function createAuthRouter(
  prisma?: PrismaClient,
  delivery?: VerificationDelivery,
  session?: SessionConfig,
): express.Router {
  const router = express.Router();
  const json = express.json({ limit: "8kb" });

  const controller = createAuthController(prisma, delivery);
  router.use((_request, response, next) => {
    response.set("Cache-Control", "no-store");
    next();
  });

  const browser = customerAccountCors(session);
  router.options(["/register", "/resend", "/verify"], browser);
  router.post(
    "/register",
    browser,
    limitAuthAttempts(),
    json,
    controller.register,
  );

  router.post(
    "/resend",
    browser,
    limitAuthAttempts(),
    json,
    controller.resendVerification,
  );

  router.post(
    "/verify",
    browser,
    limitAuthAttempts(),
    json,
    controller.verifyEmail,
  );

  return router;
}
