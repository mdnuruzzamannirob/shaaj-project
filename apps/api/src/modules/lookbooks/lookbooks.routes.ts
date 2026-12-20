import express from "express";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import type { ImageStorage } from "../../infrastructure/storage/interfaces/storage-provider.interface.ts";
import { createLookbooksController } from "./lookbooks.controller.ts";

export function createLookbooksRouter(prisma: PrismaClient, storage?: ImageStorage) {
  const router = express.Router();
  const controller = createLookbooksController(prisma, storage);
  router.get("/", controller.listLookbooks);
  router.get("/:reference", controller.getLookbook);
  return router;
}
