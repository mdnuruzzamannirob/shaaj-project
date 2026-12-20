import express from "express";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { createSettingsController } from "./settings.controller.ts";

export function createSettingsRouter(prisma: PrismaClient): express.Router {
  const router = express.Router();

  const controller = createSettingsController(prisma);
  router.get("/", controller.getSettings);

  return router;
}
