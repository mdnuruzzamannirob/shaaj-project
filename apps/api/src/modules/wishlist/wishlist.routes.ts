import express from "express";
import { searchablePagination } from "../../common/schemas/pagination.schema.ts";
import type { SessionConfig } from "../../config/jwt.config.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { requireWishlistCustomer } from "./middleware/wishlist-customer.middleware.ts";
import { createWishlistController } from "./wishlist.controller.ts";
const pagination = searchablePagination.omit({ q: true });

export function createWishlistRouter(prisma: PrismaClient, config: SessionConfig): express.Router {
  const router = express.Router();

  const controller = createWishlistController(prisma);
  router.use(requireWishlistCustomer(prisma, config));

  router.get("/", controller.listWishlist);

  router.put("/:id", controller.saveFavorite);

  router.delete("/:id", controller.removeFavorite);

  return router;
}
