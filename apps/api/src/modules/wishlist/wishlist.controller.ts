import type { RequestHandler } from "express";
import { searchablePagination } from "../../common/schemas/pagination.schema.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { wishlistProductId } from "./schemas/add-wishlist-item.schema.ts";
import { deleteWishlistItem } from "./wishlist.repository.ts";
import { getWishlist, saveWishlistItem } from "./wishlist.service.ts";

const errors = {
  400: { error: { code: "INVALID_INPUT", message: "Check request fields" } },
  403: { error: { code: "ACCESS_DENIED", message: "Access denied" } },
  404: { error: { code: "NOT_FOUND", message: "Record unavailable" } },
};

const pagination = searchablePagination.omit({ q: true });

export function createWishlistController(prisma: PrismaClient) {
  const listWishlist: RequestHandler = async (request, response) => {
    const query = pagination.safeParse(request.query);
    if (!query.success) {
      response.status(400).json(errors[400]);
      return;
    }
    const { page, limit } = query.data;
    const locale = request.acceptsLanguages("en", "bn") === "bn" ? "bn" : "en";
    response.vary("Accept-Language");
    response.json(await getWishlist(prisma, response.locals.customerId, page, limit, locale));
  };

  const saveFavorite: RequestHandler = async (request, response) => {
    const id = wishlistProductId.safeParse(request.params.id);
    if (!id.success) {
      response.status(400).json(errors[400]);
      return;
    }
    const saved = await saveWishlistItem(prisma, response.locals.customerId, id.data);
    if (!saved) {
      response.status(404).json(errors[404]);
      return;
    }
    response.json(saved);
  };

  const removeFavorite: RequestHandler = async (request, response) => {
    const id = wishlistProductId.safeParse(request.params.id);
    if (!id.success) {
      response.status(400).json(errors[400]);
      return;
    }
    await deleteWishlistItem(prisma, response.locals.customerId, id.data);
    response.json({ message: "Request accepted" });
  };

  return { listWishlist, saveFavorite, removeFavorite };
}
