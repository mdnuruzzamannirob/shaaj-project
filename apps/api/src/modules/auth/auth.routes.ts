import express from "express";
import { rateLimit } from "express-rate-limit";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { createAuthController } from "./auth.controller.ts";
import {
  type VerificationDelivery
} from "./services/email-verification.service.ts";

function limitAuthAttempts() {
  return rateLimit({
    windowMs: 60_000,
    limit: 10,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { error: { code: "RATE_LIMITED", message: "Retry later" } },
  });
}

export function createAuthRouter(prisma?: PrismaClient, delivery?: VerificationDelivery): express.Router {
  const router = express.Router();
  const json = express.json({ limit: "8kb" });

  const controller = createAuthController(prisma, delivery);
  router.use((_request, response, next) => {
    response.set("Cache-Control", "no-store");
    next();
  });

  router.post("/register", limitAuthAttempts(), json, controller.register);

  router.post("/resend", limitAuthAttempts(), json, controller.resendVerification);

  router.post("/verify", limitAuthAttempts(), json, controller.verifyEmail);

  return router;
}
