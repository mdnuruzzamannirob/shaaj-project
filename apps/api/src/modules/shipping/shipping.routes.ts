import express from "express";
import { z } from "zod";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { createShippingMethodsController } from "./controllers/shipping.controller.ts";

const id = z.uuid().transform((value) => value.toLowerCase());

export function createShippingMethodsRouter(prisma: PrismaClient): express.Router {
  const router = express.Router();
  const controller = createShippingMethodsController(prisma);
  router.get("/", controller.listEligibleMethods);
  return router;
}
