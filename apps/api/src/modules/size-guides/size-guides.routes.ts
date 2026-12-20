import express from "express";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { browse } from "./size-guides.controller.ts";

export function createSizeGuidesRouter(prisma: PrismaClient): express.Router {
  const router = express.Router();
  router.get("/", browse(prisma, false));
  return router;
}
