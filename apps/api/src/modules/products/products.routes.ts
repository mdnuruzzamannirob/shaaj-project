import express from "express";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import type { ImageStorage } from "../../infrastructure/storage/interfaces/storage-provider.interface.ts";
import { createProductsController } from "./controllers/products.controller.ts";

export function createProductsRouter(prisma: PrismaClient, mediaStorage?: ImageStorage): express.Router {
  const router = express.Router();

  const controller = createProductsController(prisma, mediaStorage);
  router.get("/:slug", controller.getProduct);
  return router;
}
