import express from "express";
import { rateLimit } from "express-rate-limit";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import type { BkashProvider } from "../../integrations/payment/bkash/bkash.provider.ts";
import { createBkashCallbackController } from "./controllers/payment-webhooks.controller.ts";

export function createPaymentWebhooksRouter(prisma: PrismaClient, bkash: BkashProvider) {
  const router = express.Router();
  const limit = rateLimit({ windowMs: 60_000, limit: 60, standardHeaders: "draft-8", legacyHeaders: false });
  router.get("/bkash/callback", limit, createBkashCallbackController(prisma, bkash));
  return router;
}
