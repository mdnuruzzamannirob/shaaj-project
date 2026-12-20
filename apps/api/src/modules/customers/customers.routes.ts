import express from "express";
import type { SessionConfig } from "../../config/jwt.config.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { createCustomersController } from "./customers.controller.ts";

export function createCustomersRouter(prisma: PrismaClient, config: SessionConfig): express.Router {
  const router = express.Router();

  const controller = createCustomersController(prisma, config);
  router.get("/", controller.getProfile);

  return router;
}
