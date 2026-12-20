import express from "express";
import type { SessionConfig } from "../../config/jwt.config.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { createAddressesController } from "./addresses.controller.ts";
import { requireAddressesCustomer } from "./middleware/addresses-customer.middleware.ts";

export function createAddressesRouter(prisma: PrismaClient, config: SessionConfig): express.Router {
  const router = express.Router();

  const controller = createAddressesController(prisma);
  router.use(requireAddressesCustomer(prisma, config));

  router.get("/", controller.listAddresses);

  const json = express.json({ limit: "8kb" });
  router.post("/", json, controller.write(false));
  router.patch("/:id", json, controller.write(true));

  router.delete("/:id", controller.removeAddress);

  return router;
}
