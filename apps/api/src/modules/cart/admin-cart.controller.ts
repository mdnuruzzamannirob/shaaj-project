import type { RequestHandler } from "express";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { listAbandonedCarts } from "./repositories/abandoned-cart.repository.ts";
import { filterAbandonedCarts } from "./schemas/filter-abandoned-carts.schema.ts";

export function createAdminCartController(prisma: PrismaClient): RequestHandler {
  return async (request, response) => {
    const query = filterAbandonedCarts.safeParse(request.query);
    if (!query.success) { response.status(400).json({ error: { code: "INVALID_INPUT", message: "Check request fields" } }); return; }
    const result = await listAbandonedCarts(prisma, query.data);
    response.json({ ...result, items: result.items.map((episode) => ({ ...episode, reminderEligible: false })) });
  };
}
