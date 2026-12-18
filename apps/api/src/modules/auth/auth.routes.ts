import express from "express";
import { rateLimit } from "express-rate-limit";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { registerCustomer } from "./auth.service.ts";
import { registerSchema } from "./schemas/register.schema.ts";
import { resendVerificationSchema, verifyEmailSchema } from "./schemas/verify-email.schema.ts";
import {
  sendEmailVerification,
  type SendVerification,
  verifyEmail,
} from "./services/email-verification.service.ts";

const accepted = { message: "Request accepted" };
const invalid = { error: { code: "INVALID_INPUT", message: "Check request fields" } };
const unavailable = { error: { code: "SERVICE_UNAVAILABLE", message: "Account service is unavailable" } };

function limitAuthAttempts() {
  return rateLimit({
    windowMs: 60_000,
    limit: 10,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { error: { code: "RATE_LIMITED", message: "Retry later" } },
  });
}

export function createAuthRouter(prisma?: PrismaClient, sendVerification?: SendVerification): express.Router {
  const router = express.Router();
  const json = express.json({ limit: "8kb" });

  router.use((_request, response, next) => {
    response.set("Cache-Control", "no-store");
    next();
  });

  router.post("/register", limitAuthAttempts(), json, async (request, response) => {
    const registration = registerSchema.safeParse(request.body);
    if (!registration.success) {
      response.status(400).json(invalid);
      return;
    }

    if (!prisma) {
      response.status(503).json(unavailable);
      return;
    }

    const created = await registerCustomer(prisma, registration.data);
    if (created && sendVerification) {
      await sendEmailVerification(prisma, sendVerification, registration.data.email);
    }
    response.json(accepted);
  });

  router.post("/resend", limitAuthAttempts(), json, async (request, response) => {
    const input = resendVerificationSchema.safeParse(request.body);
    if (!input.success) {
      response.status(400).json(invalid);
      return;
    }

    if (!prisma || !sendVerification) {
      response.status(503).json(unavailable);
      return;
    }

    await sendEmailVerification(prisma, sendVerification, input.data.email);
    response.json(accepted);
  });

  router.post("/verify", limitAuthAttempts(), json, async (request, response) => {
    const input = verifyEmailSchema.safeParse(request.body);
    if (!input.success) {
      response.status(400).json(invalid);
      return;
    }

    if (!prisma) {
      response.status(503).json(unavailable);
      return;
    }

    if (!(await verifyEmail(prisma, input.data.token))) {
      response.status(400).json(invalid);
      return;
    }

    response.json(accepted);
  });

  return router;
}
