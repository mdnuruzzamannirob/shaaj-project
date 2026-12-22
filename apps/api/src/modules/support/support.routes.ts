import express from "express";
import type { SessionConfig } from "../../config/jwt.config.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { identifyReturnCustomer } from "../returns/returns.controller.ts";
import { createReturnAccessRouter } from "../returns/returns.routes.ts";
import { createSupportController } from "./controllers/support.controller.ts";

export function createSupportRouter(prisma: PrismaClient, config: SessionConfig) {
  const router = createReturnAccessRouter(config, ["/"]);
  const controller = createSupportController(prisma);
  const customer = identifyReturnCustomer(prisma, config);
  router.get("/", customer, controller.list);
  router.post("/", customer, express.json({ limit: "32kb" }), controller.create);
  return router;
}
