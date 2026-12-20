import express from "express";
import type { SessionConfig } from "../../config/jwt.config.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { createPrivacyController } from "./controllers/privacy.controller.ts";
import { requirePrivacyCustomer } from "./middleware/privacy-customer.middleware.ts";

export function createPrivacyRouter(prisma: PrismaClient, config: SessionConfig): express.Router {
  const router = express.Router();

  const controller = createPrivacyController(prisma);
  router.use(requirePrivacyCustomer(prisma, config));

  router.get("/", controller.getPreferences);

  router.put("/consents/:purpose", express.json({ limit: "4kb" }), controller.updateConsent);

  return router;
}
