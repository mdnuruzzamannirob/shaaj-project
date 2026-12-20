import express from "express";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { createSearchController } from "./search.controller.ts";

export function createSearchRouter(prisma: PrismaClient): express.Router {
  const router = express.Router();

  const controller = createSearchController(prisma);
  router.get("/", controller.search);

  router.get("/suggestions", controller.suggest);

  return router;
}
