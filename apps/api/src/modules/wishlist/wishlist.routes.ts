import { parseCookie } from "cookie";
import express from "express";
import { z } from "zod";
import { hasValidCsrfProof } from "../../common/middleware/csrf.middleware.ts";
import { searchablePagination } from "../../common/schemas/pagination.schema.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import type { SessionConfig } from "../auth/session.routes.ts";
import { readAccessSession } from "../auth/services/token.service.ts";
import { localizedProductText } from "../products/localized-product-text.ts";
import { publicProduct } from "../products/services/publication.service.ts";

const errors = {
  400: { error: { code: "INVALID_INPUT", message: "Check request fields" } },
  403: { error: { code: "ACCESS_DENIED", message: "Access denied" } },
  404: { error: { code: "NOT_FOUND", message: "Record unavailable" } },
};
const pagination = searchablePagination.omit({ q: true });
const productIdSchema = z.uuid();

export function createWishlistRouter(prisma: PrismaClient, config: SessionConfig): express.Router {
  const router = express.Router();

  router.use(async (request, response, next) => {
    response.set("Cache-Control", "no-store");
    response.vary("Origin");
    const origin = request.get("origin");
    const write = request.method === "PUT" || request.method === "DELETE";
    const preflight = request.method === "OPTIONS";
    if (((write || preflight) && !origin) || (origin && config.origins.get(origin) !== "CUSTOMER")) {
      response.status(403).json(errors[403]);
      return;
    }
    if (origin) {
      response.set("Access-Control-Allow-Origin", origin);
      response.set("Access-Control-Allow-Credentials", "true");
    }
    if (preflight) {
      response.set("Access-Control-Allow-Methods", "GET, PUT, DELETE");
      response.set("Access-Control-Allow-Headers", "X-CSRF-Token");
      response.sendStatus(204);
      return;
    }

    const access = parseCookie(request.get("cookie") ?? "").shaaj_customer_access;
    const session = access ? await readAccessSession(prisma, config.key, access, "CUSTOMER") : null;
    if (!session || (write && !hasValidCsrfProof(request, "CUSTOMER", config.key))) {
      response.status(403).json(errors[403]);
      return;
    }
    const customer = await prisma.customer.findUnique({
      where: { userId: session.userId },
      select: { id: true },
    });
    if (!customer) {
      response.status(403).json(errors[403]);
      return;
    }
    response.locals.customerId = customer.id;
    next();
  });

  router.get("/", async (request, response) => {
    const query = pagination.safeParse(request.query);
    if (!query.success) {
      response.status(400).json(errors[400]);
      return;
    }
    const { page, limit } = query.data;
    const where = { customerId: response.locals.customerId, product: publicProduct(new Date()) };
    const [rows, total] = await prisma.$transaction([
      prisma.wishlist.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "asc" }],
        skip: (page - 1) * limit,
        take: limit,
        select: { productId: true, product: { select: { slug: true, names: true } } },
      }),
      prisma.wishlist.count({ where }),
    ], { isolationLevel: "RepeatableRead" });
    const locale = request.acceptsLanguages("en", "bn") === "bn" ? "bn" : "en";
    response.vary("Accept-Language");
    response.json({
      items: rows.map(({ productId, product }) => ({
        productId,
        name: localizedProductText(product.names, locale),
        slug: product.slug,
      })),
      page, limit, total,
    });
  });

  router.put("/:id", async (request, response) => {
    const id = productIdSchema.safeParse(request.params.id);
    if (!id.success) {
      response.status(400).json(errors[400]);
      return;
    }
    const saved = await prisma.$transaction(async (transaction) => {
      const product = await transaction.product.findFirst({
        where: { id: id.data, ...publicProduct(new Date()) },
        select: { id: true },
      });
      if (!product) return null;
      await transaction.wishlist.createMany({
        data: { customerId: response.locals.customerId, productId: product.id },
        skipDuplicates: true,
      });
      return { productId: product.id };
    });
    if (!saved) {
      response.status(404).json(errors[404]);
      return;
    }
    response.json(saved);
  });

  router.delete("/:id", async (request, response) => {
    const id = productIdSchema.safeParse(request.params.id);
    if (!id.success) {
      response.status(400).json(errors[400]);
      return;
    }
    await prisma.wishlist.deleteMany({
      where: { customerId: response.locals.customerId, productId: id.data },
    });
    response.json({ message: "Request accepted" });
  });

  return router;
}
