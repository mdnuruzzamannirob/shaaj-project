import express from "express";
import { requireStaffPermission } from "../../common/middleware/permissions.middleware.ts";
import type { SessionConfig } from "../../config/jwt.config.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { createCatalogController } from "./controllers/admin-products.controller.ts";

export function createCatalogRouter(prisma: PrismaClient, config: SessionConfig): express.Router {
  const router = express.Router();
  const json = express.json({ limit: "64kb" });

  const controller = createCatalogController(prisma);
  router.get("/products", requireStaffPermission(prisma, config, "products.read"), controller.listProducts);

  router.get("/products/:id", requireStaffPermission(prisma, config, "products.read"), controller.getProduct);

  router.post("/products", requireStaffPermission(prisma, config, "products.create", true), json, controller.write(false));
  router.patch("/products/batch", requireStaffPermission(prisma, config, "products.update", true), json, controller.updateBatch);

  router.patch("/products/:id", requireStaffPermission(prisma, config, "products.update", true), json, controller.write(true));
  return router;
}
