import express from "express";
import type { SessionConfig } from "../../config/jwt.config.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { loadReturnPolicy } from "../returns/policies/return-eligibility.policy.ts";
import { identifyReturnCustomer } from "../returns/returns.controller.ts";
import { createReturnAccessRouter } from "../returns/returns.routes.ts";
import { createExchangeController, createExchangeTrackingController } from "./exchanges.controller.ts";

export function createExchangesRouter(prisma: PrismaClient, config: SessionConfig) {
  const router = createReturnAccessRouter(config, ["/"]);
  router.post("/", identifyReturnCustomer(prisma, config), express.json({ limit: "4kb" }),
    createExchangeController(prisma, loadReturnPolicy(process.env)));
  return router;
}


export function createExchangeTrackingRouter(prisma: PrismaClient, config: SessionConfig) {
  const router = createReturnAccessRouter(config, ["/"]);
  router.get("/", identifyReturnCustomer(prisma, config), createExchangeTrackingController(prisma));
  return router;
}
