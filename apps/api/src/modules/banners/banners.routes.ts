import express from "express";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import type { ImageStorage } from "../../infrastructure/storage/interfaces/storage-provider.interface.ts";
import { browse } from "./banners.controller.ts";

export function createBannersRouter(prisma: PrismaClient, storage?: ImageStorage): express.Router {
  const router = express.Router();
  router.get("/", browse(prisma, false, storage));
  return router;
}
