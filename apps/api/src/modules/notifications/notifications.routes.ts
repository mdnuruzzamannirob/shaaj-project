import express from "express";
import type { SessionConfig } from "../../config/jwt.config.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { identifyReturnCustomer } from "../returns/returns.controller.ts";
import { createReturnAccessRouter } from "../returns/returns.routes.ts";
import { createNotificationsController } from "./notifications.controller.ts";

export function createNotificationPreferencesRouter(prisma: PrismaClient, config: SessionConfig) {
  const router = createReturnAccessRouter(config, ["/"], "GET, PATCH");
  const controller = createNotificationsController(prisma);
  const customer = identifyReturnCustomer(prisma, config);
  router.get("/", customer, controller.preferences);
  router.patch("/", customer, express.json({ limit: "2kb" }), controller.update);
  return router;
}


export function createCustomerNotificationsRouter(prisma: PrismaClient, config: SessionConfig) {
  const router = createReturnAccessRouter(config, ["/", "/:id/read"], "GET, PUT");
  const controller = createNotificationsController(prisma);
  const customer = identifyReturnCustomer(prisma, config);
  router.get("/", customer, controller.list);
  router.put("/:id/read", customer, controller.read);
  return router;
}
