import express from "express";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { createLocationsController } from "./locations.controller.ts";

export function createLocationsRouter(prisma: PrismaClient): express.Router {
  const router = express.Router();

  const controller = createLocationsController(prisma);
  router.get("/", controller.listLocations);

  return router;
}
