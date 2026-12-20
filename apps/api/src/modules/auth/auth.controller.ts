import type { RequestHandler } from "express";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { registerCustomer } from "./auth.service.ts";
import { registerSchema } from "./schemas/register.schema.ts";
import { resendVerificationSchema, verifyEmailSchema } from "./schemas/verify-email.schema.ts";
import {
  deliverStagedVerification,
  resendEmailVerification, verifyEmail, type VerificationDelivery
} from "./services/email-verification.service.ts";

const accepted = { message: "Request accepted" };

const invalid = { error: { code: "INVALID_INPUT", message: "Check request fields" } };

const unavailable = { error: { code: "SERVICE_UNAVAILABLE", message: "Account service is unavailable" } };

export function createAuthController(prisma?: PrismaClient, delivery?: VerificationDelivery) {
  const register: RequestHandler = async (request, response) => {
    const registration = registerSchema.safeParse(request.body);
    if (!registration.success) {
      response.status(400).json(invalid);
      return;
    }

    if (!prisma) {
      response.status(503).json(unavailable);
      return;
    }

    const staged = await registerCustomer(prisma, registration.data, delivery?.key);
    if (staged && delivery) deliverStagedVerification(prisma, delivery, registration.data.email, staged);
    response.json(accepted);
  };

  const handleResendVerification: RequestHandler = async (request, response) => {
    const input = resendVerificationSchema.safeParse(request.body);
    if (!input.success) {
      response.status(400).json(invalid);
      return;
    }

    if (!prisma || !delivery) {
      response.status(503).json(unavailable);
      return;
    }

    await resendEmailVerification(prisma, delivery, input.data.email);
    response.json(accepted);
  };

  const handleVerifyEmail: RequestHandler = async (request, response) => {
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
  };

  return { register, resendVerification: handleResendVerification, verifyEmail: handleVerifyEmail };
}
