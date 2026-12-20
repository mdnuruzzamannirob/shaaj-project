import express from "express";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { createCollectionsController } from "./collections.controller.ts";

export function createCollectionsRouter(prisma: PrismaClient): express.Router {
  const router = express.Router();

  const controller = createCollectionsController(prisma);
  router.get("/", controller.listCollections);

  router.get("/:slug", controller.getCollection);
  return router;
}
