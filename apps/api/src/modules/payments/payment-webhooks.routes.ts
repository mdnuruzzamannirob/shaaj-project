import express from "express";
import { rateLimit } from "express-rate-limit";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { createBkashCallbackController, createSslcommerzIpnController } from "./controllers/payment-webhooks.controller.ts";
import type { PaymentGateways } from "./services/payments.service.ts";

export function createPaymentWebhooksRouter(prisma: PrismaClient, gateways: PaymentGateways) {
  const router = express.Router();
  const limit = rateLimit({ windowMs: 60_000, limit: 60, standardHeaders: "draft-8", legacyHeaders: false });
  if (gateways.bkash) router.get("/bkash/callback", limit, createBkashCallbackController(prisma, gateways.bkash));
  if (gateways.sslcommerz) {
    router.post("/sslcommerz/callback", limit, express.urlencoded({ extended: false, limit: "16kb" }),
      createSslcommerzIpnController(prisma, gateways.sslcommerz));
  }
  return router;
}
