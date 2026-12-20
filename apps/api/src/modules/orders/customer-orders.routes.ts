import express from "express";
import { searchablePagination } from "../../common/schemas/pagination.schema.ts";
import type { SessionConfig } from "../../config/jwt.config.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { createCustomerOrdersController } from "./controllers/orders.controller.ts";

const pagination = searchablePagination.omit({ q: true });

export function createCustomerOrdersRouter(prisma: PrismaClient, config: SessionConfig) {
  const router = express.Router();
  const controller = createCustomerOrdersController(prisma, config);
  router.get("/", controller.listOrders);
  return router;
}
